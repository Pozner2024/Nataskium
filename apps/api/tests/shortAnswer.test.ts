import { SHORT_ANSWER_ACTIVITY } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { parseActivityOutput } from '../src/features/ai/application/parseActivityOutput'
import { makeCheckShortAnswer, makeFinishShortAnswer, type PlayableShortAnswer } from '../src/features/play'
import { AppError } from '../src/shared/errors'

const TOKEN = 's'.repeat(22)
const UPDATED_AT = new Date('2026-12-07T10:00:00.000Z')
const VERSION = UPDATED_AT.toISOString()

function makePlayable(overrides: Partial<PlayableShortAnswer> = {}): PlayableShortAnswer {
  return {
    title: 'Продукты и числа',
    showAnswers: true,
    gradingScale: 'five',
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    updatedAt: UPDATED_AT,
    questions: [
      { text: 'Сладкий кристаллический продукт?', imageId: null, answers: ['сахар', 'сахароза'] },
      { text: 'Сколько будет 2 + 2?', imageId: null, answers: ['4', 'четыре'] },
    ],
    ...overrides,
  }
}

async function errorOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
    return null
  } catch (error) {
    return error
  }
}

describe('play shortAnswer use-cases', () => {
  it('учитывает знак числа и символы языка при проверке и в итогах', async () => {
    const shortAnswer = {
      findByShareToken: vi.fn(async () => makePlayable({
        questions: [
          { text: 'Чему равен результат?', imageId: null, answers: ['5'] },
          { text: 'Как называется язык?', imageId: null, answers: ['C++'] },
        ],
      })),
    }
    const check = makeCheckShortAnswer({ shortAnswer })
    const finish = makeFinishShortAnswer({ shortAnswer })

    expect(await check(TOKEN, { version: VERSION, questionIndex: 0, answer: '(-5)' })).toMatchObject({ correct: false })
    expect(await check(TOKEN, { version: VERSION, questionIndex: 1, answer: 'C' })).toMatchObject({ correct: false })
    expect((await finish(TOKEN, { version: VERSION, answers: ['(-5)', 'C'] })).result.correctCount).toBe(0)
    expect((await finish(TOKEN, { version: VERSION, answers: ['5', 'C++'] })).result.correctCount).toBe(2)
  })

  it('checkShortAnswer: засчитывает опечатки и синонимы и всегда возвращает основной ответ', async () => {
    const check = makeCheckShortAnswer({
      shortAnswer: { findByShareToken: vi.fn(async () => makePlayable()) },
    })

    expect(await check(TOKEN, { version: VERSION, questionIndex: 0, answer: 'сехар' })).toEqual({
      correct: true,
      correctAnswer: 'сахар',
    })
    expect(await check(TOKEN, { version: VERSION, questionIndex: 0, answer: 'сахара' })).toEqual({
      correct: true,
      correctAnswer: 'сахар',
    })
    expect(await check(TOKEN, { version: VERSION, questionIndex: 1, answer: 'четыри' })).toEqual({
      correct: true,
      correctAnswer: '4',
    })
    expect(await check(TOKEN, { version: VERSION, questionIndex: 0, answer: 'соль' })).toEqual({
      correct: false,
      correctAnswer: 'сахар',
    })
  })

  it('checkShortAnswer: 404 при showAnswers = false, 409 при старой версии, 400 при выходе за границы', async () => {
    const checkHidden = makeCheckShortAnswer({
      shortAnswer: { findByShareToken: vi.fn(async () => makePlayable({ showAnswers: false })) },
    })
    const hiddenErr = await errorOf(checkHidden(TOKEN, { version: VERSION, questionIndex: 0, answer: 'сахар' }))
    expect(hiddenErr).toBeInstanceOf(AppError)
    expect((hiddenErr as AppError).status).toBe(404)

    const check = makeCheckShortAnswer({
      shortAnswer: { findByShareToken: vi.fn(async () => makePlayable()) },
    })
    const conflictErr = await errorOf(check(TOKEN, { version: 'old-version', questionIndex: 0, answer: 'сахар' }))
    expect((conflictErr as AppError).status).toBe(409)

    const rangeErr = await errorOf(check(TOKEN, { version: VERSION, questionIndex: 5, answer: 'сахар' }))
    expect((rangeErr as AppError).status).toBe(400)
  })

  it('finishShortAnswer: считает процент и оценку, возвращает review только при showAnswers = true', async () => {
    const finishShown = makeFinishShortAnswer({
      shortAnswer: { findByShareToken: vi.fn(async () => makePlayable({ showAnswers: true })) },
    })
    const resShown = await finishShown(TOKEN, { version: VERSION, answers: ['сехар', null] })
    expect(resShown.result.correctCount).toBe(1)
    expect(resShown.result.totalCount).toBe(2)
    expect(resShown.result.percent).toBe(50)
    expect(resShown.review).toEqual([
      { correct: true, correctAnswer: 'сахар' },
      { correct: false, correctAnswer: '4' },
    ])

    const finishHidden = makeFinishShortAnswer({
      shortAnswer: { findByShareToken: vi.fn(async () => makePlayable({ showAnswers: false })) },
    })
    const resHidden = await finishHidden(TOKEN, { version: VERSION, answers: ['сахара', 'четыре'] })
    expect(resHidden.result.percent).toBe(100)
    expect(resHidden.review).toBeUndefined()

    const badLengthErr = await errorOf(finishHidden(TOKEN, { version: VERSION, answers: ['сахар'] }))
    expect((badLengthErr as AppError).status).toBe(400)
  })
})

describe('AI parseActivityOutput (shortanswer)', () => {
  it('парсит вопросы, дедуплицирует синонимы, отбрасывает ответы длиннее 2 слов и ограничивает count', () => {
    const raw = JSON.stringify({
      title: 'География',
      questions: [
        { text: 'Столица Франции?', answers: ['Париж', 'париж', 'Город Париж'] },
        { text: 'Невалидный ответ', answers: ['слишком много слов здесь'] },
        { text: 'Столица Италии?', answers: ['Рим'] },
        { text: 'Лишний вопрос', answers: ['Мадрид'] },
      ],
    })
    const parsed = parseActivityOutput(raw, {
      kind: SHORT_ANSWER_ACTIVITY,
      prompt: 'Столицы Европы',
      ageRange: '12-14',
      language: 'ru',
      count: 2,
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok || parsed.data.kind !== SHORT_ANSWER_ACTIVITY) return
    expect(parsed.data.questions).toEqual([
      { text: 'Столица Франции?', imageId: null, answers: ['Париж', 'Город Париж'] },
      { text: 'Столица Италии?', imageId: null, answers: ['Рим'] },
    ])
  })
})
