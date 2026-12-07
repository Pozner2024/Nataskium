import { describe, expect, it } from 'vitest'
import {
  AI_SHORT_ANSWER_MAX_QUESTIONS,
  SHORT_ANSWER_ACTIVITY,
  aiGenerateInputSchema,
  aiGenerateResponseSchema,
  playShortAnswerResponseSchema,
  shortAnswerInputSchema,
  shortAnswerQuestionSchema,
} from './index'

const VALID_INPUT = {
  title: 'Столицы мира',
  showAnswers: true,
  gradingScale: 'five' as const,
  group: 'other',
  timer: { mode: 'none' as const },
  introTheme: 'nataskium-night' as const,
  questions: [
    { text: 'Столица Франции?', imageId: null, answers: ['Париж'] },
    { text: 'Двухсловный ответ?', imageId: null, answers: ['Санкт-Петербург', 'Северная столица'] },
  ],
}

describe('shortAnswer schemas', () => {
  it('принимает валидное задание с 1–2 словами и опциональным синонимом', () => {
    expect(shortAnswerInputSchema.safeParse(VALID_INPUT).success).toBe(true)
  })

  it('отклоняет ответ длиннее 2 слов и ответ из одной пунктуации', () => {
    expect(shortAnswerQuestionSchema.safeParse({ text: 'Q?', imageId: null, answers: ['один два три'] }).success).toBe(false)
    expect(shortAnswerQuestionSchema.safeParse({ text: 'Q?', imageId: null, answers: ['...'] }).success).toBe(false)
  })

  it('отклоняет больше 2 вариантов ответа и дубликат синонима', () => {
    expect(shortAnswerQuestionSchema.safeParse({ text: 'Q?', imageId: null, answers: ['а', 'б', 'в'] }).success).toBe(false)
    expect(shortAnswerQuestionSchema.safeParse({ text: 'Q?', imageId: null, answers: ['Ёж', 'еж'] }).success).toBe(false)
  })

  it('разрешает одинаковые тексты вопросов, но запрещает дубликаты imageId', () => {
    const sameText = {
      ...VALID_INPUT,
      questions: [
        { text: 'Что на картинке?', imageId: null, answers: ['Кот'] },
        { text: 'Что на картинке?', imageId: null, answers: ['Пёс'] },
      ],
    }
    expect(shortAnswerInputSchema.safeParse(sameText).success).toBe(true)

    const dupImageId = '11111111-1111-4111-8111-111111111111'
    const dupImages = {
      ...VALID_INPUT,
      questions: [
        { text: 'Q1', imageId: dupImageId, answers: ['Кот'] },
        { text: 'Q2', imageId: dupImageId, answers: ['Пёс'] },
      ],
    }
    expect(shortAnswerInputSchema.safeParse(dupImages).success).toBe(false)
  })

  it('playShortAnswerResponseSchema отклоняет лишние поля (answers, imageId)', () => {
    const validPlay = {
      type: SHORT_ANSWER_ACTIVITY,
      title: 'Тест',
      showAnswers: true,
      version: 'v1',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      questions: [{ text: 'Q?', imageUrl: null }],
    }
    expect(playShortAnswerResponseSchema.safeParse(validPlay).success).toBe(true)
    expect(
      playShortAnswerResponseSchema.safeParse({
        ...validPlay,
        questions: [{ text: 'Q?', imageUrl: null, answers: ['Париж'] }],
      }).success,
    ).toBe(false)
  })

  it('aiGenerateInputSchema и aiGenerateResponseSchema проверяют границы AI (1..10)', () => {
    expect(AI_SHORT_ANSWER_MAX_QUESTIONS).toBe(10)
    expect(
      aiGenerateInputSchema.safeParse({
        kind: SHORT_ANSWER_ACTIVITY,
        prompt: 'Столицы Европы',
        ageRange: '12-14',
        language: 'ru',
        count: 10,
      }).success,
    ).toBe(true)
    expect(
      aiGenerateInputSchema.safeParse({
        kind: SHORT_ANSWER_ACTIVITY,
        prompt: 'Столицы Европы',
        ageRange: '12-14',
        language: 'ru',
        count: 11,
      }).success,
    ).toBe(false)
    expect(
      aiGenerateResponseSchema.safeParse({
        kind: SHORT_ANSWER_ACTIVITY,
        title: 'Столицы',
        questions: [{ text: 'Столица Франции?', imageId: null, answers: ['Париж'] }],
      }).success,
    ).toBe(true)
  })
})
