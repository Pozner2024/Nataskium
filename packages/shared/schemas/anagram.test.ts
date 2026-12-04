import { describe, expect, it } from 'vitest'
import {
  anagramInputSchema,
  playAnagramCheckInputSchema,
  playAnagramResponseSchema,
} from './anagram'

const VALID_INPUT = {
  title: 'Столицы Европы',
  showAnswers: true,
  gradingScale: 'five' as const,
  group: 'other',
  timer: { mode: 'none' as const },
  introTheme: 'nataskium-night' as const,
  items: [
    { word: 'Париж', hint: 'Столица Франции' },
    { word: 'Берлин', hint: '' },
  ],
}

describe('anagram schemas', () => {
  it('принимает валидную анаграмму с подсказкой и без', () => {
    expect(anagramInputSchema.safeParse(VALID_INPUT).success).toBe(true)
  })

  it('отклоняет слова с пробелами, короче 2 букв и из одинаковых букв', () => {
    expect(
      anagramInputSchema.safeParse({
        ...VALID_INPUT,
        items: [{ word: 'Новый год', hint: '' }, { word: 'Берлин', hint: '' }],
      }).success,
    ).toBe(false)

    expect(
      anagramInputSchema.safeParse({
        ...VALID_INPUT,
        items: [{ word: 'А', hint: '' }, { word: 'Берлин', hint: '' }],
      }).success,
    ).toBe(false)

    expect(
      anagramInputSchema.safeParse({
        ...VALID_INPUT,
        items: [{ word: 'ааа', hint: '' }, { word: 'Берлин', hint: '' }],
      }).success,
    ).toBe(false)
  })

  it('отклоняет дубликаты слов без учёта регистра', () => {
    expect(
      anagramInputSchema.safeParse({
        ...VALID_INPUT,
        items: [{ word: 'Париж', hint: '' }, { word: 'париж', hint: '' }],
      }).success,
    ).toBe(false)
  })

  it('playAnagramResponseSchema strict отклоняет лишние поля', () => {
    const valid = {
      type: 'anagram',
      title: 'Столицы',
      showAnswers: true,
      version: 'v1',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      items: [{ letters: ['Ж', 'И', 'Р', 'А', 'П'], hint: 'Франция' }],
    }
    expect(playAnagramResponseSchema.safeParse(valid).success).toBe(true)
    expect(playAnagramResponseSchema.safeParse({ ...valid, words: ['Париж'] }).success).toBe(false)
  })

  it('playAnagramCheckInputSchema валидирует индекс и ответ', () => {
    expect(playAnagramCheckInputSchema.safeParse({ version: 'v1', index: 0, answer: 'ПАРИЖ' }).success).toBe(true)
    expect(playAnagramCheckInputSchema.safeParse({ version: 'v1', index: -1, answer: 'ПАРИЖ' }).success).toBe(false)
  })
})
