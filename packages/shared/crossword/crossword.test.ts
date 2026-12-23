import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_KINDS,
  CROSSWORD_ACTIVITY,
  crosswordInputSchema,
  playActivityResponseSchema,
  playCrosswordResponseSchema,
} from '../schemas'
import {
  assignCrosswordNumbers,
  crosswordKey,
  generateCrosswordLayout,
  splitCrosswordCells,
  validateCrosswordLayout,
} from './index'

const CONNECTED_ITEMS = [
  { word: 'Космос', clue: 'Вселенная за пределами Земли' },
  { word: 'Солнце', clue: 'Звезда нашей системы' },
  { word: 'Луна', clue: 'Спутник Земли' },
  { word: 'Марс', clue: 'Красная планета' },
]

describe('crossword normalization', () => {
  it('нормализует ё=е, ß→ss и сохраняет диакритику DE/FR', () => {
    expect(crosswordKey('Ёлка')).toBe(crosswordKey('елка'))
    expect(crosswordKey('Straße')).toBe('strasse')
    expect(splitCrosswordCells('Straße')).toEqual(['S', 'T', 'R', 'A', 'S', 'S', 'E'])
    expect(crosswordKey('schön')).not.toBe(crosswordKey('schon'))
    expect(crosswordKey('café')).not.toBe(crosswordKey('cafe'))
  })
})

describe('generateCrosswordLayout & validateCrosswordLayout', () => {
  it('строит 100% связную и валидную сетку детерминированно по seed', () => {
    const a = generateCrosswordLayout(CONNECTED_ITEMS, 1)
    const b = generateCrosswordLayout(CONNECTED_ITEMS, 1)
    expect(a.ok).toBe(true)
    expect(b).toEqual(a)
    if (!a.ok) return

    expect(validateCrosswordLayout(a)).toBeNull()
    expect(a.words).toHaveLength(CONNECTED_ITEMS.length)
    const numbered = assignCrosswordNumbers(a.words)
    expect(numbered.every((w) => w.number >= 1)).toBe(true)
  })

  // Сетка строится заново при каждом запросе игры: смена алгоритма сбила бы уже начатые прохождения
  it('сетка обычного набора равна эталону', () => {
    const layout = generateCrosswordLayout(CONNECTED_ITEMS, 1)
    if (!layout.ok) throw new Error('layout failed')

    expect([layout.width, layout.height]).toEqual([8, 6])
    expect(layout.words.map(({ word, row, col, direction }) => [word, row, col, direction])).toEqual([
      ['Космос', 0, 3, 'down'],
      ['Солнце', 4, 2, 'across'],
      ['Луна', 2, 5, 'down'],
      ['Марс', 2, 0, 'across'],
    ])
  })

  it('слова из одной повторяющейся буквы не вешают подбор, сетка остаётся предсказуемой', () => {
    const items = Array.from({ length: 15 }, (_, i) => ({ word: 'a'.repeat(i) + 'b' + 'a'.repeat(19 - i), clue: `d${i}` }))
    const startedAt = performance.now()
    const layout = generateCrosswordLayout(items, 1)
    const elapsedMs = performance.now() - startedAt

    expect(elapsedMs).toBeLessThan(500)
    expect(layout.ok).toBe(true)
    if (layout.ok) expect(validateCrosswordLayout(layout)).toBeNull()
    expect(generateCrosswordLayout(items, 1)).toEqual(layout)
  })

  it('возвращает unplacedIndexes для слов без общих букв', () => {
    const result = generateCrosswordLayout(
      [
        { word: 'Кот', clue: 'Питомец' },
        { word: 'Ток', clue: 'Электричество' },
        { word: 'Шум', clue: 'Громкий звук' },
      ],
      1,
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.unplacedIndexes).toContain(2)
  })

  it('отклоняет разорванную сетку в validateCrosswordLayout', () => {
    const error = validateCrosswordLayout({
      width: 3,
      height: 3,
      words: [
        { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
        { word: 'Шум', clue: 'Звук', row: 2, col: 0, direction: 'across' },
      ],
    })
    expect(error).toBe('Words must form a connected crossword')
  })
})

describe('crossword Zod schemas', () => {
  it('зарегистрирован в ACTIVITY_KINDS и валидирует входные данные', () => {
    expect(CROSSWORD_ACTIVITY).toBe('crossword')
    expect(ACTIVITY_KINDS).toContain('crossword')

    const layout = generateCrosswordLayout(CONNECTED_ITEMS, 1)
    expect(layout.ok).toBe(true)
    if (!layout.ok) return

    const valid = crosswordInputSchema.safeParse({
      title: 'Космос',
      showAnswers: true,
      gradingScale: null,
      content: { width: layout.width, height: layout.height, words: layout.words },
    })
    expect(valid.success).toBe(true)

    // Цифры и пробелы запрещены
    const withDigits = crosswordInputSchema.safeParse({
      title: 'Космос',
      content: {
        width: layout.width,
        height: layout.height,
        words: [{ ...layout.words[0]!, word: 'Марс2' }, ...layout.words.slice(1)],
      },
    })
    expect(withDigits.success).toBe(false)
  })

  it('playCrosswordResponseSchema строго запрещает утечку поля word', () => {
    const base = {
      type: 'crossword' as const,
      title: 'Космос',
      showAnswers: true,
      version: 'v1',
      timer: { mode: 'none' as const },
      introTheme: 'nataskium-night' as const,
      width: 5,
      height: 5,
      words: [
        { number: 1, direction: 'across' as const, row: 0, col: 0, length: 4, clue: 'Спутник' },
        { number: 2, direction: 'down' as const, row: 0, col: 0, length: 4, clue: 'Планета' },
        { number: 3, direction: 'across' as const, row: 3, col: 0, length: 4, clue: 'Звезда' },
      ],
    }
    expect(playCrosswordResponseSchema.safeParse(base).success).toBe(true)
    expect(playActivityResponseSchema.safeParse(base).success).toBe(true)

    const leaky = {
      ...base,
      words: [{ ...base.words[0]!, word: 'Луна' }, ...base.words.slice(1)],
    }
    expect(playCrosswordResponseSchema.safeParse(leaky).success).toBe(false)
  })
})
