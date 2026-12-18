import { setTimeout } from 'node:timers/promises'
import {
  ACTIVITY_STATS_BATCH_SIZE,
  activityStatsResponseSchema,
  matchingResponseSchema,
  playActivityResponseSchema,
  playFinishResponseSchema,
  playMatchingFinishResponseSchema,
  playResolveCodeResponseSchema,
  playTrueFalseFinishResponseSchema,
  quizResponseSchema,
  trueFalseResponseSchema,
} from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher } from './authFixtures'
import { measureRehearsal } from './localRehearsalMetrics'
import { createTestPrisma, truncateAll } from './testDatabase'

const CLASS_SIZE = 30
const CLASSROOM_IP = '10.0.0.27'
const ITEMS_PER_LESSON = 4
const POOL_SAMPLE_INTERVAL_MS = 5

const STATES = [
  { statement: 'В декабре 31 день.', answer: true },
  { statement: 'В неделе восемь дней.', answer: false },
  { statement: 'Треугольник имеет три стороны.', answer: true },
  { statement: 'Один час длится сто минут.', answer: false },
]
const PAIRS = [
  { term: 'Париж', definition: 'Столица Франции' },
  { term: 'Рим', definition: 'Столица Италии' },
  { term: 'Осло', definition: 'Столица Норвегии' },
  { term: 'Рига', definition: 'Столица Латвии' },
]
const QUESTIONS = PAIRS.map(({ term, definition }, index) => ({
  text: definition, imageId: null,
  options: [
    { text: term, isCorrect: true, imageId: null },
    { text: PAIRS[(index + 1) % PAIRS.length]!.term, isCorrect: false, imageId: null },
  ],
}))
const PATTERNS = [
  { hits: [true, true, true, true], percent: 100, grade: '5' },
  { hits: [true, true, true, false], percent: 75, grade: '4' },
  { hits: [true, false, true, false], percent: 50, grade: '3' },
  { hits: [false, false, false, true], percent: 25, grade: '2' },
  { hits: [false, false, false, false], percent: 0, grade: '2' },
] as const
const PER_PATTERN_ITEM_HITS = [3, 2, 3, 2]
const AVERAGE_PERCENT = 50

type LessonKind = 'quiz' | 'truefalse' | 'matching'
type App = ReturnType<typeof createTestApp>
type Lesson = { kind: LessonKind; id: string; shareToken: string; joinCode: string }
type Learner = { lesson: Lesson; version: string; pattern: typeof PATTERNS[number] }
type PgPoolSample = { connections: number; active: number; advisoryWaiters: number }

function post(app: App, path: string, body: unknown, authorization?: string) {
  return app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(authorization ? { authorization } : {}) },
    body: JSON.stringify(body),
  }, fromIp(CLASSROOM_IP))
}

async function createLesson(app: App, authorization: string, kind: LessonKind): Promise<Lesson> {
  const settings = {
    title: 'Проверка урока', group: 'other', gradingScale: 'five',
    timer: { mode: 'limit', seconds: 60 }, showAnswers: false,
  }
  if (kind === 'quiz') {
    const response = await post(app, '/api/quizzes', { ...settings, questions: QUESTIONS, shuffleQuestions: false }, authorization)
    expect(response.status).toBe(201)
    return { kind, ...quizResponseSchema.parse(await response.json()).quiz }
  }
  if (kind === 'truefalse') {
    const response = await post(app, '/api/true-false', { ...settings, items: STATES, shuffleQuestions: false }, authorization)
    expect(response.status).toBe(201)
    return { kind, ...trueFalseResponseSchema.parse(await response.json()).trueFalse }
  }
  const response = await post(app, '/api/matchings', { ...settings, pairs: PAIRS }, authorization)
  expect(response.status).toBe(201)
  return { kind, ...matchingResponseSchema.parse(await response.json()).matching }
}

async function joinAndLoad(app: App, lesson: Lesson, pattern: Learner['pattern']): Promise<Learner> {
  const resolved = await post(app, '/api/play/resolve-code', { code: lesson.joinCode })
  expect(resolved.status).toBe(200)
  const { shareToken } = playResolveCodeResponseSchema.parse(await resolved.json())
  expect(shareToken).toBe(lesson.shareToken)
  const response = await app.request(`/api/play/${shareToken}`, {}, fromIp(CLASSROOM_IP))
  expect(response.status).toBe(200)
  const opened = playActivityResponseSchema.parse(await response.json())
  expect(opened.type).toBe(lesson.kind)
  if (opened.type === 'quiz') return { lesson, pattern, version: opened.quiz.version }
  if (opened.type === 'truefalse') return { lesson, pattern, version: opened.trueFalse.version }
  if (opened.type === 'matching') return { lesson, pattern, version: opened.matching.version }
  throw new Error('Unexpected classroom exercise type')
}

async function finish(app: App, learner: Learner) {
  const { lesson, version, pattern } = learner
  const path = `/api/play/${lesson.shareToken}`
  const finishRoute = lesson.kind === 'quiz' ? '/finish' : lesson.kind === 'truefalse' ? '/true-false/finish' : '/matching/finish'
  const schema = lesson.kind === 'quiz' ? playFinishResponseSchema
    : lesson.kind === 'truefalse' ? playTrueFalseFinishResponseSchema : playMatchingFinishResponseSchema
  const answers = pattern.hits.map((hit, index) => {
    if (lesson.kind === 'quiz') return [hit ? 0 : 1]
    if (lesson.kind === 'matching') return hit ? PAIRS[index]!.term : null
    return hit ? STATES[index]!.answer : !STATES[index]!.answer
  })
  const response = await post(app, path + finishRoute, { version, answers })
  expect(response.status).toBe(200)
  const { result } = schema.parse(await response.json())
  expect(result).toEqual({
    percent: pattern.percent, grade: pattern.grade, correctCount: pattern.hits.filter(Boolean).length,
    partialCount: 0, totalCount: ITEMS_PER_LESSON,
  })
}

async function withPoolSamples<T>(scenario: string, work: () => Promise<T>): Promise<T> {
  if (process.env.NATASKIUM_REHEARSAL_TIMING !== '1') return work()

  const observer = await createTestPrisma()
  const peak: PgPoolSample = { connections: 0, active: 0, advisoryWaiters: 0 }
  let count = 0
  let done = false
  let observed = true
  const samples = (async () => {
    while (!done) {
      const [sample] = await observer.$queryRaw<PgPoolSample[]>`
        SELECT count(*)::int AS connections, count(*) FILTER (WHERE state = 'active')::int AS active,
               count(*) FILTER (WHERE wait_event_type = 'Lock' AND wait_event = 'advisory')::int AS "advisoryWaiters"
        FROM pg_stat_activity
        WHERE datname = current_database() AND backend_type = 'client backend' AND pid <> pg_backend_pid()
      `
      if (sample) {
        count++
        peak.connections = Math.max(peak.connections, sample.connections)
        peak.active = Math.max(peak.active, sample.active)
        peak.advisoryWaiters = Math.max(peak.advisoryWaiters, sample.advisoryWaiters)
      }
      if (!done) await setTimeout(POOL_SAMPLE_INTERVAL_MS)
    }
  })().catch(() => { observed = false })
  try {
    return await work()
  } finally {
    done = true
    await samples
    await observer.$disconnect()
    console.info(JSON.stringify({ scenario, poolSamples: count, poolSampleSucceeded: observed, peak }))
  }
}

async function readStats(app: App, authorization: string, id: string) {
  const response = await app.request(`/api/quizzes/${id}/stats`, { headers: { authorization } }, fromIp())
  expect(response.status).toBe(200)
  return activityStatsResponseSchema.parse(await response.json())
}

describe('Репетиция класса: одновременное завершение урока (R06)', () => {
  let prisma: PrismaClient

  beforeAll(async () => { prisma = await createTestPrisma() })
  beforeEach(async () => { await truncateAll(prisma) })
  afterAll(async () => {
    await truncateAll(prisma)
    await prisma.$disconnect()
  })

  it.each([
    { scenario: 'r06-same-exercise', kinds: ['quiz'] as const },
    { scenario: 'r06-mixed-exercises', kinds: ['quiz', 'truefalse', 'matching'] as const },
  ])('$scenario: 30 учащихся за одним IP получают оценки, опубликованные итоги согласованы', async ({ scenario, kinds }) => {
    const teacher = await createTeacher(prisma, 'qa-classroom-rehearsal@example.test')
    const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
    const authorization = `Bearer ${await tokens.signAccessToken(teacher.id)}`
    const app = createTestApp({ prisma })
    const lessons = await Promise.all(kinds.map((kind) => createLesson(app, authorization, kind)))
    const learnersPerLesson = CLASS_SIZE / lessons.length
    expect(learnersPerLesson % ACTIVITY_STATS_BATCH_SIZE).toBe(0)
    const assignments = lessons.flatMap((lesson) => Array.from({ length: learnersPerLesson }, (_, index) => ({
      lesson, pattern: PATTERNS[index % PATTERNS.length]!,
    })))

    const learners = await measureRehearsal(`${scenario}-join-load`, (measure) =>
      Promise.all(assignments.map(({ lesson, pattern }) => measure(() => joinAndLoad(app, lesson, pattern)))),
    )
    expect(learners).toHaveLength(CLASS_SIZE)
    for (const lesson of lessons) {
      expect(await readStats(app, authorization, lesson.id)).toMatchObject({
        completions: 0, averagePercent: null, items: [],
      })
    }

    await withPoolSamples(scenario, () => measureRehearsal(`${scenario}-finish`, (measure) =>
      Promise.all(learners.map((learner) => measure(() => finish(app, learner)))),
    ))

    const cycles = learnersPerLesson / PATTERNS.length
    const correctByItem = PER_PATTERN_ITEM_HITS.map((hits) => hits * cycles)
    let totalPublished = 0
    for (const lesson of lessons) {
      const published = await readStats(app, authorization, lesson.id)
      totalPublished += published.completions
      expect(published).toMatchObject({
        supported: true, completions: learnersPerLesson, averagePercent: AVERAGE_PERCENT,
        items: correctByItem.map((correct, index) => ({
          index, attempts: learnersPerLesson, correct, wrong: learnersPerLesson - correct,
          errorRate: Math.round((learnersPerLesson - correct) * 100 / learnersPerLesson),
        })),
      })
      expect(await prisma.quizStats.findUnique({ where: { quizId: lesson.id } })).toMatchObject({
        completions: learnersPerLesson, publishedCompletions: learnersPerLesson,
        percentSum: BigInt(AVERAGE_PERCENT * learnersPerLesson),
        publishedPercentSum: BigInt(AVERAGE_PERCENT * learnersPerLesson),
      })
      const items = await prisma.quizItemStat.findMany({
        where: { quizId: lesson.id }, orderBy: { itemIndex: 'asc' },
        select: { itemIndex: true, attempts: true, correct: true, publishedAttempts: true, publishedCorrect: true },
      })
      expect(items).toEqual(correctByItem.map((correct, itemIndex) => ({
        itemIndex, attempts: learnersPerLesson, correct, publishedAttempts: learnersPerLesson, publishedCorrect: correct,
      })))
    }
    expect(totalPublished).toBe(CLASS_SIZE)
  })
})
