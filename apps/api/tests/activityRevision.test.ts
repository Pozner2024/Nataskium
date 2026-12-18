import type { QuizInput } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { makeQuizRouter } from '../src/features/quizzes/presentation/quizRoutes'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'

const ID = '60a6da10-f0d2-4794-a6cf-d4d8012a49af'
const TEACHER_ID = 'eeb15ea1-1b01-464b-8824-f02d2ef89159'
const FIRST = new Date('2026-12-16T08:00:00.000Z')
const NEXT = new Date('2026-12-16T08:00:00.001Z')
const INPUT: QuizInput = {
  title: 'Столицы',
  group: 'other',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: null,
  customGradingScale: null,
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  questions: [{
    text: 'Столица Франции?',
    imageId: null,
    options: [
      { text: 'Париж', isCorrect: true, imageId: null },
      { text: 'Рим', isCorrect: false, imageId: null },
    ],
  }],
}

function makeClient() {
  const snapshot = { ...INPUT, id: ID, shareToken: 'abcdefghijklmnopqrstuv', joinCode: '1234', updatedAt: FIRST }
  const limiter = createRateLimiter({ max: 10, windowMs: 60_000, maxTrackedKeys: 10 })
  const update = vi.fn(async () => ({ ...snapshot, updatedAt: NEXT }))
  const move = vi.fn(async () => {})
  const app = makeQuizRouter({
    getQuiz: async () => snapshot,
    updateQuiz: update,
    moveQuizToFolder: move,
    listQuizzes: vi.fn(),
    listTrashedQuizzes: vi.fn(),
    createQuiz: vi.fn(),
    deleteQuiz: vi.fn(),
    restoreQuiz: vi.fn(),
    permanentDeleteQuiz: vi.fn(),
    imageUrl: () => null,
    requireAuth: async (c, next) => {
      c.set('teacherId', TEACHER_ID)
      await next()
    },
    limiters: { read: limiter, write: limiter, create: limiter },
  })
  app.onError(makeErrorHandler(false))

  function patch(ifMatch?: string) {
    return app.request(`/${ID}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', ...(ifMatch === undefined ? {} : { 'if-match': ifMatch }) },
      body: JSON.stringify(INPUT),
    })
  }
  return { app, patch, update, move }
}

describe('сохранение версии задания через API редактора', () => {
  it.each([undefined, '', '*'])('не записывает содержимое без точной версии (%s)', async (ifMatch) => {
    const { patch, update } = makeClient()

    const rejected = await patch(ifMatch)

    expect(rejected.status).toBe(428)
    expect(rejected.headers.get('cache-control')).toBe('no-store')
    expect(update).not.toHaveBeenCalled()
  })

  it('передаёт в use-case точную версию и возвращает следующую', async () => {
    const { app, patch, update } = makeClient()
    const loaded = await app.request(`/${ID}`)
    expect(loaded.status).toBe(200)
    const etag = loaded.headers.get('etag')
    expect(etag).toBe(`"${ID}:${FIRST.toISOString()}"`)

    const result = await patch(etag!)

    expect(result.status).toBe(200)
    expect(update).toHaveBeenCalledExactlyOnceWith(TEACHER_ID, ID, INPUT, FIRST)
    expect(result.headers.get('etag')).toBe(`"${ID}:${NEXT.toISOString()}"`)
  })

  it('оставляет перенос в папку независимым от версии редактора', async () => {
    const { app, move, update } = makeClient()
    const result = await app.request(`/${ID}/folder`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ folderId: null }),
    })
    expect(result.status).toBe(204)
    expect(move).toHaveBeenCalledExactlyOnceWith(TEACHER_ID, ID, { folderId: null })
    expect(update).not.toHaveBeenCalled()
  })
})
