import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { makeResolveJoinCode } from '../src/features/play'
import { makeCreateQuiz } from '../src/features/quizzes'
import { RateLimitedError } from '../src/shared/errors'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode } from '../src/shared/utils'
import { makeFakeQuizImages, makeFakeQuizRepository } from './fakes/quizFakes'

const TOKEN = 'A'.repeat(22)

describe('randomJoinCode', () => {
  it('генерирует цифровой код нужной длины без ведущего нуля', () => {
    for (const length of [4, 5, 6, 7, 8]) {
      const code = randomJoinCode(length)
      expect(code).toMatch(new RegExp(`^[1-9][0-9]{${length - 1}}$`))
    }
  })
})

describe('makeResolveJoinCode', () => {
  const makeLimiter = (max = 2) => createRateLimiter({ max, windowMs: 60_000, maxTrackedKeys: 100 })

  it('возвращает shareToken для найденного кода и освобождает резерв лимитера', async () => {
    const failureLimiter = makeLimiter(1)
    const resolve = makeResolveJoinCode({
      quizzes: { findShareTokenByJoinCode: vi.fn().mockResolvedValue(TOKEN) },
      failureLimiter,
    })

    await expect(resolve('1.2.3.4', { code: '1234' })).resolves.toEqual({ shareToken: TOKEN })
    // Если бы резерв не освободился, второй запрос при max=1 получил бы 429
    await expect(resolve('1.2.3.4', { code: '1234' })).resolves.toEqual({ shareToken: TOKEN })
  })

  it('класс за общим IP одновременно вводит один правильный код', async () => {
    const find = vi.fn().mockResolvedValue(TOKEN)
    const resolve = makeResolveJoinCode({ quizzes: { findShareTokenByJoinCode: find }, failureLimiter: makeLimiter(1) })
    const requests = Array.from({ length: 30 }, () => resolve('1.2.3.4', { code: '1234' }))
    const results = await Promise.all(requests)
    expect(results.every(({ shareToken }) => shareToken === TOKEN)).toBe(true)
    expect(find).toHaveBeenCalledTimes(1)
  })

  it('возвращает 404 при неизвестном коде и блокирует 429 после исчерпания лимита ошибок', async () => {
    const failureLimiter = makeLimiter(2)
    const resolve = makeResolveJoinCode({
      quizzes: { findShareTokenByJoinCode: vi.fn().mockResolvedValue(null) },
      failureLimiter,
    })

    await expect(resolve('1.2.3.4', { code: '9999' })).rejects.toMatchObject({ status: 404 })
    await expect(resolve('1.2.3.4', { code: '9998' })).rejects.toMatchObject({ status: 404 })
    await expect(resolve('1.2.3.4', { code: '9997' })).rejects.toBeInstanceOf(RateLimitedError)
  })

  it('освобождает резерв лимитера при ошибке БД', async () => {
    const failureLimiter = makeLimiter(1)
    const find = vi.fn().mockRejectedValueOnce(new Error('DB down')).mockResolvedValueOnce(TOKEN)
    const resolve = makeResolveJoinCode({ quizzes: { findShareTokenByJoinCode: find }, failureLimiter })

    await expect(resolve('1.2.3.4', { code: '1234' })).rejects.toThrow('DB down')
    await expect(resolve('1.2.3.4', { code: '1234' })).resolves.toEqual({ shareToken: TOKEN })
  })
})

  const QUIZ_INPUT = {
    title: 'Тест',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: 'other',
    timer: { mode: 'none' as const },
    introTheme: 'nataskium-night' as const,
    questions: [
      {
        text: 'Вопрос?',
        imageId: null,
        options: [
          { text: 'Да', isCorrect: true, imageId: null },
          { text: 'Нет', isCorrect: false, imageId: null },
        ],
      },
    ],
  }

describe('createQuiz: эскалация длины joinCode при коллизиях', () => {
  it('переходит с 4 цифр на 5 после 8 коллизий', async () => {
    const quizzes = makeFakeQuizRepository()
    const { links } = makeFakeQuizImages()
    const seenLengths: number[] = []
    const createQuiz = makeCreateQuiz({
      quizzes,
      transaction: (work) => work({ quizzes, images: links }),
      imageFiles: null,
      generateJoinCode: (length) => {
        seenLengths.push(length)
        // Первые 8 попыток (все 4-значные) возвращают один и тот же занятый код
        return length === 4 ? '1111' : '55555'
      },
    })


    const first = await createQuiz('teacher-1', QUIZ_INPUT)
    expect(first.joinCode).toBe('1111')

    seenLengths.length = 0
    const second = await createQuiz('teacher-1', QUIZ_INPUT)
    expect(second.joinCode).toBe('55555')
    expect(seenLengths).toEqual([...JOIN_CODE_LENGTH_SCHEDULE.slice(0, 9)])
  })

  it('возвращает 500 после исчерпания попыток и сохраняет только задания с занятыми кодами', async () => {
    const quizzes = makeFakeQuizRepository()
    const { links } = makeFakeQuizImages()
    const codeForLength = (length: number) => '1'.repeat(length)
    for (const length of new Set(JOIN_CODE_LENGTH_SCHEDULE)) {
      await quizzes.create('owner', QUIZ_INPUT, length.toString().repeat(22), codeForLength(length))
    }
    const generateJoinCode = vi.fn(codeForLength)
    const createQuiz = makeCreateQuiz({
      quizzes,
      transaction: (work) => work({ quizzes, images: links }),
      imageFiles: null,
      generateJoinCode,
    })
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const app = new Hono()
    app.onError(makeErrorHandler(false))
    app.post('/', async (c) => c.json(await createQuiz('teacher-1', QUIZ_INPUT), 201))

    try {
      const response = await app.request('/', { method: 'POST' })
      expect(response.status).toBe(500)
      expect(generateJoinCode.mock.calls).toEqual(JOIN_CODE_LENGTH_SCHEDULE.map((length) => [length]))
      await expect(quizzes.countByTeacher('teacher-1')).resolves.toBe(0)
      await expect(quizzes.countByTeacher('owner')).resolves.toBe(new Set(JOIN_CODE_LENGTH_SCHEDULE).size)
    } finally {
      logError.mockRestore()
    }
  })
})
