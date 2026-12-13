import { describe, expect, it } from 'vitest'
import { MISSING_LETTERS_ACTIVITY, playMissingLettersResponseSchema } from '@nataskium/shared/schemas'
import { buildActivityPrompt } from '../src/features/ai/application/buildActivityPrompt'
import { parseActivityOutput } from '../src/features/ai/application/parseActivityOutput'
import {
  makeCheckMissingLetters,
  makeFinishMissingLetters,
  toPlayMissingLettersResponse,
  type PlayMissingLettersSource,
  type PlayableMissingLetters,
} from '../src/features/play'
import { toActivityThumbnail } from '../src/shared/application/activityThumbnail'

const UPDATED_AT = new Date('2026-12-13T12:00:00.000Z')
const TOKEN = 'abcdefghijklmnopqrstuv'

function wordsActivity(overrides: Partial<PlayableMissingLetters> = {}): PlayableMissingLetters {
  return {
    title: 'Безударные гласные',
    showAnswers: true,
    shuffleQuestions: true,
    gradingScale: 'five',
    customGradingScale: null,
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    updatedAt: UPDATED_AT,
    content: {
      format: 'words',
      answerMode: 'choices',
      items: [
        {
          word: 'молоко',
          hint: 'Белый напиток',
          imageId: '11111111-1111-4111-8111-111111111111',
          gaps: [
            { start: 1, end: 2, distractors: ['а', 'е'] },
            { start: 3, end: 4, distractors: ['а'] },
          ],
        },
        {
          word: 'берёза',
          hint: '',
          imageId: null,
          gaps: [{ start: 3, end: 4, distractors: ['е', 'о'] }],
        },
      ],
    },
    ...overrides,
  }
}

function textActivity(overrides: Partial<PlayableMissingLetters> = {}): PlayableMissingLetters {
  return {
    title: 'Орфография в тексте',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: 'ten',
    customGradingScale: null,
    timer: { mode: 'none' },
    introTheme: 'nataskium-day',
    updatedAt: UPDATED_AT,
    content: {
      format: 'text',
      answerMode: 'keyboard',
      text: 'В лесу растёт берёза.',
      gaps: [
        { start: 8, end: 9, distractors: [] },
        { start: 17, end: 18, distractors: [] },
      ],
    },
    ...overrides,
  }
}

const sourceOf = (activity: PlayableMissingLetters): PlayMissingLettersSource => ({
  findByShareToken: async (token) => (token === TOKEN ? activity : null),
})

describe('missingLetters play response, check, finish', () => {
  it('toPlayMissingLettersResponse не отдаёт скрытые буквы, imageId и gapLength, а варианты перемешивает', () => {
    const reverseShuffle = <T,>(items: readonly T[]) => [...items].reverse()
    const play = toPlayMissingLettersResponse(
      wordsActivity(),
      (id) => `https://cdn.example.test/${id}.webp`,
      reverseShuffle,
    )

    expect(playMissingLettersResponseSchema.safeParse(play).success).toBe(true)
    expect(play.type).toBe(MISSING_LETTERS_ACTIVITY)
    expect(play.answerMode).toBe('choices')
    expect(play.content.format).toBe('words')
    if (play.content.format === 'words') {
      expect(play.content.items[0]?.segments).toEqual(['м', 'л', 'ко'])
      expect(play.content.items[0]?.imageUrl).toBe('https://cdn.example.test/11111111-1111-4111-8111-111111111111.webp')
      expect(play.content.items[0]?.choices).toEqual([
        ['е', 'а', 'о'],
        ['а', 'о'],
      ])
    }
    const rawJson = JSON.stringify(play)
    expect(rawJson).not.toContain('молоко')
    expect(rawJson).not.toContain('берёза')
    expect(rawJson).not.toContain('gapLength')
    expect(rawJson).not.toContain('imageId')
  })

  it('checkMissingLetters работает только для words + showAnswers, строго проверяет ё/е и версию', async () => {
    const activity = wordsActivity()
    const play = toPlayMissingLettersResponse(activity, () => null, (items) => [...items])
    const check = makeCheckMissingLetters({ missingLetters: sourceOf(activity) })

    const res = await check(TOKEN, { version: play.version, itemIndex: 0, answers: ['О', 'а'] })
    expect(res).toEqual({ results: [true, false], correctAnswers: ['о', 'о'] })

    const yoRes = await check(TOKEN, { version: play.version, itemIndex: 1, answers: ['е'] })
    expect(yoRes).toEqual({ results: [false], correctAnswers: ['ё'] })

    await expect(check(TOKEN, { version: 'stale', itemIndex: 0, answers: ['о', 'о'] })).rejects.toMatchObject({
      status: 409,
    })

    const hiddenCheck = makeCheckMissingLetters({ missingLetters: sourceOf(wordsActivity({ showAnswers: false })) })
    await expect(hiddenCheck(TOKEN, { version: play.version, itemIndex: 0, answers: ['о', 'о'] })).rejects.toMatchObject({
      status: 404,
    })

    const textCheck = makeCheckMissingLetters({ missingLetters: sourceOf(textActivity()) })
    const textPlay = toPlayMissingLettersResponse(textActivity(), () => null, (items) => [...items])
    await expect(textCheck(TOKEN, { version: textPlay.version, itemIndex: 0, answers: ['а'] })).rejects.toMatchObject({
      status: 404,
    })
  })

  it('finishMissingLetters считает оценку по каждому пропуску и скрывает review при showAnswers: false', async () => {
    const activity = wordsActivity()
    const play = toPlayMissingLettersResponse(activity, () => null, (items) => [...items])
    const finish = makeFinishMissingLetters({ missingLetters: sourceOf(activity) })

    // 2 из 3 пропусков верны (66% по правилу summarizeQuiz)
    const res = await finish(TOKEN, { version: play.version, answers: ['о', null, 'ё'] })
    expect(res.result.correctCount).toBe(2)
    expect(res.result.totalCount).toBe(3)
    expect(res.result.percent).toBe(66)
    expect(res.review).toEqual({
      results: [true, false, true],
      correctAnswers: ['о', 'о', 'ё'],
    })

    const hiddenFinish = makeFinishMissingLetters({
      missingLetters: sourceOf(textActivity({ showAnswers: false })),
    })
    const textPlay = toPlayMissingLettersResponse(textActivity({ showAnswers: false }), () => null, (items) => [...items])
    const textRes = await hiddenFinish(TOKEN, { version: textPlay.version, answers: ['а', 'ё'] })
    expect(textRes.result.percent).toBe(100)
    expect(textRes.review).toBeUndefined()
  })

  it('toActivityThumbnail маскирует пропущенные буквы для words и text', () => {
    const wordsThumb = toActivityThumbnail(
      {
        type: MISSING_LETTERS_ACTIVITY,
        questionCount: 3,
        head: [
          {
            format: 'words',
            item: {
              word: 'молоко',
              hint: 'Напиток',
              imageId: null,
              gaps: [{ start: 1, end: 2, distractors: ['а'] }],
            },
          },
        ],
      },
      () => null,
    )
    expect(wordsThumb).toEqual({
      type: MISSING_LETTERS_ACTIVITY,
      format: 'words',
      segments: ['м', 'локо'],
      hint: 'Напиток',
      imageUrl: null,
      gapCount: 3,
    })

    const textThumb = toActivityThumbnail(
      {
        type: MISSING_LETTERS_ACTIVITY,
        questionCount: 2,
        head: [
          {
            format: 'text',
            text: 'В лесу растёт берёза.',
            gaps: [
              { start: 8, end: 9, distractors: [] },
              { start: 17, end: 18, distractors: [] },
            ],
          },
        ],
      },
      () => null,
    )
    expect(textThumb).toEqual({
      type: MISSING_LETTERS_ACTIVITY,
      format: 'text',
      segments: ['В лесу р', 'стёт бер', 'за.'],
      hint: '',
      imageUrl: null,
      gapCount: 2,
    })
  })

  it('AI prompt & parser разбирают [пропуски] для words и text и подставляют дистракторы', () => {
    const wordsInput = {
      kind: MISSING_LETTERS_ACTIVITY,
      prompt: 'Безударные гласные',
      ageRange: '9-11' as const,
      language: 'ru' as const,
      count: 2,
      format: 'words' as const,
      answerMode: 'choices' as const,
    } as const
    const messages = buildActivityPrompt(wordsInput)
    expect(messages).toHaveLength(2)

    const parsedWords = parseActivityOutput(
      JSON.stringify({
        title: 'Словарные слова',
        items: [
          { word: 'м[о]локо', hint: 'Напиток', distractors: [['а', 'е']] },
          // без дистракторов — должны подставиться автоматически через suggestDistractors
          { word: 'к[о]рова', hint: 'Животное' },
        ],
      }),
      wordsInput,
    )
    expect(parsedWords.ok).toBe(true)
    if (parsedWords.ok && parsedWords.data.kind === MISSING_LETTERS_ACTIVITY && parsedWords.data.content.format === 'words') {
      expect(parsedWords.data.content.items).toHaveLength(2)
      expect(parsedWords.data.content.items[0]?.word).toBe('молоко')
      expect(parsedWords.data.content.items[1]?.gaps[0]?.distractors.length).toBeGreaterThanOrEqual(1)
    }

    const textInput = {
      kind: MISSING_LETTERS_ACTIVITY,
      prompt: 'Правописание',
      ageRange: '12-14' as const,
      language: 'ru' as const,
      count: 2,
      format: 'text' as const,
      answerMode: 'keyboard' as const,
    } as const
    const parsedText = parseActivityOutput(
      JSON.stringify({
        title: 'Весна в лесу',
        text: 'В л[е]су р[а]стёт берёза.',
      }),
      textInput,
    )
    expect(parsedText.ok).toBe(true)
    if (parsedText.ok && parsedText.data.kind === MISSING_LETTERS_ACTIVITY && parsedText.data.content.format === 'text') {
      expect(parsedText.data.content.text).toBe('В лесу растёт берёза.')
      expect(parsedText.data.content.gaps).toEqual([
        { start: 3, end: 4, distractors: [] },
        { start: 8, end: 9, distractors: [] },
      ])
    }
  })
})
