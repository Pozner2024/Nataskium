import {
  MAX_OPTIONS,
  MAX_QUESTIONS,
  QUESTION_TEXT_MAX_LENGTH,
  compatibleTemplatesResponseSchema,
  quizWriteInputSchema,
  type ActivityKind,
  type CompatibleTemplatesResponse,
  type QuizInput,
} from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher } from './authFixtures'
import { measureRehearsal, profileRehearsal } from './localRehearsalMetrics'
import { createTestPrisma, nextTestJoinCode, truncateAll } from './testDatabase'

const SERIES_SIZE = 24
const BURST_WIDTH = 6
const BURST_COUNT = 3
const SMALL_QUESTIONS = 3
const SMALL_OPTIONS = 2
const FIXTURE_REVISION = new Date('2026-12-01T10:00:00.000Z')
const VOCABULARY = [
  'алгебра', 'литература', 'астрономия', 'архитектура', 'арифметика', 'география', 'грамматика',
  'геометрия', 'информатика', 'история', 'тригонометрия', 'картография', 'орфография', 'анатомия',
  'ботаника', 'биология', 'геология', 'гидрология', 'метеорология', 'океанография', 'палеонтология',
  'зоология', 'ихтиология', 'орнитология', 'энтомология', 'лингвистика', 'фонетика', 'морфология',
  'семантика', 'синтаксис', 'логика', 'социология', 'психология', 'экономика', 'статистика', 'экология',
  'механика', 'акустика', 'оптика', 'физика', 'химия', 'астрология', 'музыка', 'живопись', 'скульптура',
  'театроведение', 'хореография', 'этнография', 'археология', 'филология',
]

function makeQuestions(count: number, optionCount: number): QuizInput['questions'] {
  const clue = 'Область знаний из школьного списка. Прочитайте формулировку, сравните предложенные понятия и выберите нужное. '
  return VOCABULARY.slice(0, count).map((_, index) => ({
    text: count === MAX_QUESTIONS
      ? (`Термин ${index + 1}. ` + clue.repeat(2)).slice(0, QUESTION_TEXT_MAX_LENGTH)
      : `Что мы обсуждали на занятии ${index + 1}?`,
    imageId: null,
    options: Array.from({ length: optionCount }, (_, option) => ({
      text: VOCABULARY[(index + option) % VOCABULARY.length]!,
      isCorrect: option === 0,
      imageId: null,
    })),
  }))
}

function fixture(teacherId: string, index: number, questions: QuizInput['questions']) {
  const input = quizWriteInputSchema.parse({
    title: `Проверка шаблонов ${index}`, group: 'other', questions, showAnswers: false, gradingScale: null,
  })
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    shareToken: `qa_r05_${String(index).padStart(15, '0')}`,
    joinCode: nextTestJoinCode(),
    title: input.title,
    teacherId,
    questions: input.questions,
    isPublic: false,
    updatedAt: FIXTURE_REVISION,
  }
}

function observedTargets(responses: readonly CompatibleTemplatesResponse[]): Set<ActivityKind> {
  return new Set(responses.flatMap((response) => response.compatibleTemplates))
}

describe('Репетиция кабинета: совместимые шаблоны (R05)', () => {
  let prisma: PrismaClient

  beforeAll(async () => { prisma = await createTestPrisma() })
  beforeEach(async () => { await truncateAll(prisma) })
  afterAll(async () => {
    await truncateAll(prisma)
    await prisma.$disconnect()
  })

  it('сравнивает холодный и тёплый запросы на разных объёмах без порога по времени', async () => {
    const teacher = await createTeacher(prisma, 'qa-rehearsal-teacher@example.test')
    const smallQuestions = makeQuestions(SMALL_QUESTIONS, SMALL_OPTIONS)
    const maxQuestions = makeQuestions(MAX_QUESTIONS, MAX_OPTIONS)
    expect(maxQuestions).toHaveLength(MAX_QUESTIONS)

    const warmSmall = fixture(teacher.id, 1, smallQuestions)
    const warmMax = fixture(teacher.id, 2, maxQuestions)
    const small = Array.from({ length: SERIES_SIZE }, (_, index) => fixture(teacher.id, index + 10, smallQuestions))
    const max = Array.from({ length: SERIES_SIZE }, (_, index) => fixture(teacher.id, index + 50, maxQuestions))
    const burst = Array.from({ length: BURST_WIDTH * BURST_COUNT }, (_, index) => fixture(teacher.id, index + 100, maxQuestions))
    await prisma.quiz.createMany({ data: [warmSmall, warmMax, ...small, ...max, ...burst] })

    const app = createTestApp({ prisma })
    const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
    const headers = { authorization: `Bearer ${await tokens.signAccessToken(teacher.id)}` }
    async function read(id: string) {
      const response = await app.request(`/api/quizzes/${id}/compatible-templates`, { headers }, fromIp())
      expect(response.status).toBe(200)
      return compatibleTemplatesResponseSchema.parse(await response.json())
    }

    const knownSmall = await read(warmSmall.id)
    const knownMax = await read(warmMax.id)
    const coldSmall = await measureRehearsal('r05-small-cold', async (measure) => {
      const results: CompatibleTemplatesResponse[] = []
      for (const { id } of small) results.push(await measure(() => read(id)))
      return results
    })
    await measureRehearsal('r05-small-hot', async (measure) => {
      for (let index = 0; index < SERIES_SIZE; index++) expect(await measure(() => read(warmSmall.id))).toEqual(knownSmall)
    })
    const coldMax = await profileRehearsal('r05-max-cold', () => measureRehearsal('r05-max-cold', async (measure) => {
      const results: CompatibleTemplatesResponse[] = []
      for (const { id } of max) results.push(await measure(() => read(id)))
      return results
    }))
    await measureRehearsal('r05-max-hot', async (measure) => {
      for (let index = 0; index < SERIES_SIZE; index++) expect(await measure(() => read(warmMax.id))).toEqual(knownMax)
    })
    await measureRehearsal('r05-max-cold-burst-6', async (measure) => {
      for (let start = 0; start < burst.length; start += BURST_WIDTH) {
        const batch = burst.slice(start, start + BURST_WIDTH)
        await Promise.all(batch.map(({ id }) => measure(() => read(id))))
      }
    })

    expect(observedTargets(coldSmall)).toContain('wordsearch')
    expect(observedTargets(coldMax)).toContain('crossword')
    expect(observedTargets(coldMax)).toContain('wordsearch')
    expect(coldMax.every(({ details }) => details.every(({ totalCount }) => totalCount === MAX_QUESTIONS))).toBe(true)
  })
})
