import { CUSTOM_GRADING_SCALE, QUESTION_POINTS, summarizeQuiz } from '../grading'
import { describe, expect, it } from 'vitest'
import {
  AI_COMBO_MAX_BLOCKS,
  COMBO_ACTIVITY,
  aiGenerateInputSchema,
  aiGenerateResponseSchema,
  comboInputSchema,
  comboWriteInputSchema,
  customGradingScaleSchema,
  playComboAnswerSchema,
  playComboResponseSchema,
} from './index'

const VALID_BLOCKS = [
  {
    kind: 'quiz' as const,
    question: {
      text: 'Столица Франции?',
      imageId: null,
      options: [
        { text: 'Париж', isCorrect: true, imageId: null },
        { text: 'Рим', isCorrect: false, imageId: null },
      ],
    },
  },
  { kind: 'truefalse' as const, item: { statement: 'Земля круглая', answer: true } },
  { kind: 'shortanswer' as const, question: { text: 'Сладкий продукт?', imageId: null, answers: ['сахар', 'сахароза'] } },
  { kind: 'anagram' as const, item: { word: 'Париж', hint: 'Столица Франции' } },
]

describe('customGradingScaleSchema & summarizeQuiz', () => {
  it('нормализует порядок по убыванию minPercent и считает оценку по своей шкале', () => {
    const parsed = customGradingScaleSchema.parse([
      { minPercent: 0, label: 'Незачёт' },
      { minPercent: 60, label: 'Зачёт' },
      { minPercent: 90, label: 'Отлично' },
    ])
    expect(parsed.map((step) => step.minPercent)).toEqual([90, 60, 0])

    expect(summarizeQuiz([QUESTION_POINTS, QUESTION_POINTS], CUSTOM_GRADING_SCALE, parsed).grade).toBe('Отлично')
    expect(summarizeQuiz([QUESTION_POINTS, QUESTION_POINTS, 0], CUSTOM_GRADING_SCALE, parsed).grade).toBe('Зачёт')
    expect(summarizeQuiz([0, 0], CUSTOM_GRADING_SCALE, parsed).grade).toBe('Незачёт')
  })

  it('корректно отрабатывает граничные пороги (75% vs 74%, 50% vs 49%, 0%, 100%)', () => {
    const scale = customGradingScaleSchema.parse([
      { minPercent: 75, label: 'Отлично' },
      { minPercent: 50, label: 'Зачёт' },
      { minPercent: 0, label: 'Незачёт' },
    ])
    const gradeAt = (percent: number) =>
      summarizeQuiz(
        Array.from({ length: 100 }, (_, i) => (i < percent ? QUESTION_POINTS : 0)),
        CUSTOM_GRADING_SCALE,
        scale,
      ).grade

    expect(gradeAt(100)).toBe('Отлично')
    expect(gradeAt(75)).toBe('Отлично')
    expect(gradeAt(74)).toBe('Зачёт')
    expect(gradeAt(50)).toBe('Зачёт')
    expect(gradeAt(49)).toBe('Незачёт')
    expect(gradeAt(0)).toBe('Незачёт')
  })

  it('отклоняет шкалу без порога 0%, с дублями процентов или меньше 2 ступеней', () => {
    expect(customGradingScaleSchema.safeParse([{ minPercent: 0, label: 'Зачёт' }]).success).toBe(false)
    expect(
      customGradingScaleSchema.safeParse([
        { minPercent: 80, label: '5' },
        { minPercent: 50, label: '4' },
      ]).success,
    ).toBe(false)
    expect(
      customGradingScaleSchema.safeParse([
        { minPercent: 50, label: '4' },
        { minPercent: 50, label: '3' },
        { minPercent: 0, label: '2' },
      ]).success,
    ).toBe(false)
  })
})

describe('combo schemas', () => {
  it('проверяет одинаковые текстовые варианты при записи, сохраняя чтение старых блоков', () => {
    const input = {
      title: 'Микс',
      showAnswers: true,
      blocks: [
        {
          kind: 'quiz',
          question: {
            text: 'Столица Франции?',
            options: [
              { text: 'Париж', isCorrect: true },
              { text: 'Париж', isCorrect: false },
            ],
          },
        },
        VALID_BLOCKS[1],
      ],
    }

    expect(comboInputSchema.safeParse(input).success).toBe(true)
    expect(comboWriteInputSchema.safeParse(input).error?.issues).toMatchObject([
      { path: ['blocks', 0, 'question', 'options', 1, 'text'] },
    ])
  })

  it('принимает валидный combo без оценки и со своей шкалой', () => {
    expect(
      comboInputSchema.safeParse({
        title: 'Микс',
        showAnswers: true,
        gradingScale: null,
        customGradingScale: null,
        group: 'other',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: VALID_BLOCKS,
      }).success,
    ).toBe(true)

    expect(
      comboInputSchema.safeParse({
        title: 'Микс со шкалой',
        showAnswers: true,
        gradingScale: 'custom',
        customGradingScale: [
          { minPercent: 70, label: 'Зачёт' },
          { minPercent: 0, label: 'Незачёт' },
        ],
        group: 'other',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: VALID_BLOCKS,
      }).success,
    ).toBe(true)
  })

  it('отклоняет несогласованные gradingScale / customGradingScale и дубликат imageId', () => {
    expect(
      comboInputSchema.safeParse({
        title: 'Ошибка шкалы',
        showAnswers: true,
        gradingScale: 'custom',
        customGradingScale: null,
        group: 'other',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: VALID_BLOCKS,
      }).success,
    ).toBe(false)

    const dupId = '11111111-1111-4111-8111-111111111111'
    expect(
      comboInputSchema.safeParse({
        title: 'Дубль картинки',
        showAnswers: true,
        gradingScale: null,
        customGradingScale: null,
        group: 'other',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: [
          {
            kind: 'quiz',
            question: {
              text: 'Q1',
              imageId: dupId,
              options: [
                { text: 'A', isCorrect: true, imageId: null },
                { text: 'B', isCorrect: false, imageId: null },
              ],
            },
          },
          { kind: 'shortanswer', question: { text: 'Q2', imageId: dupId, answers: ['Париж'] } },
        ],
      }).success,
    ).toBe(false)
  })

  it('playComboResponseSchema отклоняет лишние поля ответов (.strict)', () => {
    expect(
      playComboResponseSchema.safeParse({
        type: COMBO_ACTIVITY,
        title: 'Микс',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: [
          { kind: 'truefalse', statement: 'Земля круглая', answer: true },
          { kind: 'shortanswer', text: 'Q?', imageUrl: null },
        ],
      }).success,
    ).toBe(false)
  })

  it('playComboAnswerSchema отклоняет дубликаты индексов в selected', () => {
    expect(playComboAnswerSchema.safeParse({ kind: 'quiz', selected: [0, 1] }).success).toBe(true)
    expect(playComboAnswerSchema.safeParse({ kind: 'quiz', selected: [0, 0] }).success).toBe(false)
  })

  it('aiGenerateInputSchema и aiGenerateResponseSchema проверяют blockKinds и count (2..12)', () => {
    expect(AI_COMBO_MAX_BLOCKS).toBe(12)
    expect(
      aiGenerateInputSchema.safeParse({
        kind: COMBO_ACTIVITY,
        prompt: 'География',
        ageRange: '12-14',
        language: 'ru',
        count: 6,
        blockKinds: ['quiz', 'shortanswer'],
      }).success,
    ).toBe(true)
    expect(
      aiGenerateInputSchema.safeParse({
        kind: COMBO_ACTIVITY,
        prompt: 'География',
        ageRange: '12-14',
        language: 'ru',
        count: 6,
        blockKinds: [],
      }).success,
    ).toBe(false)
    expect(
      aiGenerateResponseSchema.safeParse({
        kind: COMBO_ACTIVITY,
        title: 'География',
        blocks: VALID_BLOCKS,
      }).success,
    ).toBe(true)
  })

  it('принимает блоки missingletters и rankorder и проверяет пропуски, дубли картинок и strict play-схему', () => {
    const imgA = '11111111-1111-4111-8111-111111111111'
    const imgB = '22222222-2222-4222-8222-222222222222'
    const validMixed = {
      title: 'Микс 6 типов',
      showAnswers: true,
      gradingScale: null,
      customGradingScale: null,
      group: 'other',
      timer: { mode: 'none' as const },
      introTheme: 'nataskium-night' as const,
      blocks: [
        {
          kind: 'missingletters' as const,
          answerMode: 'choices' as const,
          item: {
            word: 'молоко',
            hint: 'Напиток',
            imageId: imgA,
            gaps: [
              { start: 1, end: 2, distractors: ['а', 'е'] },
              { start: 3, end: 4, distractors: ['а'] },
            ],
          },
        },
        {
          kind: 'rankorder' as const,
          content: {
            prompt: 'От ближайшей к Солнцу',
            startLabel: 'Ближе',
            endLabel: 'Дальше',
            items: [
              { text: 'Меркурий', imageId: imgB },
              { text: 'Венера', imageId: null },
              { text: 'Земля', imageId: null },
            ],
          },
        },
      ],
    }
    expect(comboInputSchema.safeParse(validMixed).success).toBe(true)

    // Дистракторы в keyboard-режиме запрещены
    expect(
      comboInputSchema.safeParse({
        ...validMixed,
        blocks: [
          { ...validMixed.blocks[0], answerMode: 'keyboard' },
          validMixed.blocks[1],
        ],
      }).success,
    ).toBe(false)

    // Дубликат imageId между missingletters и rankorder запрещён
    expect(
      comboInputSchema.safeParse({
        ...validMixed,
        blocks: [
          validMixed.blocks[0],
          {
            kind: 'rankorder',
            content: {
              ...validMixed.blocks[1].content,
              items: [
                { text: 'Меркурий', imageId: imgA },
                { text: 'Венера', imageId: null },
                { text: 'Земля', imageId: null },
              ],
            },
          },
        ],
      }).success,
    ).toBe(false)

    // Strict play-схема не пропускает скрытые поля
    expect(
      playComboResponseSchema.safeParse({
        type: COMBO_ACTIVITY,
        title: 'Микс',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: [
          { kind: 'missingletters', answerMode: 'keyboard', segments: ['м', 'локо'], hint: '', imageUrl: null, word: 'молоко' },
          { kind: 'rankorder', prompt: '', startLabel: '', endLabel: '', items: [{ text: '1', imageUrl: null }, { text: '2', imageUrl: null }, { text: '3', imageUrl: null }] },
        ],
      }).success,
    ).toBe(false)
  })
})
