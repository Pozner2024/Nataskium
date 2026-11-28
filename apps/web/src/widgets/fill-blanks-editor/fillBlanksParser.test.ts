import { MAX_FILL_BLANKS } from '@nataskium/shared/schemas'
import { describe, expect, it } from 'vitest'
import {
  normalizeSegmentText,
  parseFillBlanksText,
  serializeFillBlanksText,
  unmarkBlankInText,
  wrapSelectionAsBlank,
} from './fillBlanksParser'

describe('parseFillBlanksText', () => {
  it('пустой текст и текст без пропусков дают 1 сегмент и 0 пропусков', () => {
    expect(parseFillBlanksText('')).toEqual({
      segments: [''],
      blanks: [],
      spans: [],
      syntaxErrors: [],
    })
    expect(parseFillBlanksText('Просто связный текст')).toEqual({
      segments: ['Просто связный текст'],
      blanks: [],
      spans: [],
      syntaxErrors: [],
    })
  })

  it('разбирает пропуски, сохраняя граничные пробелы и переносы строк в сегментах', () => {
    const parsed = parseFillBlanksText('Столица — [Париж].\nРека — [Сена].')

    expect(parsed.segments).toEqual(['Столица — ', '.\nРека — ', '.'])
    expect(parsed.blanks).toEqual(['Париж', 'Сена'])
    expect(parsed.spans).toEqual([
      { index: 0, rawWord: 'Париж', word: 'Париж', start: 10, end: 17 },
      { index: 1, rawWord: 'Сена', word: 'Сена', start: 26, end: 32 },
    ])
    expect(parsed.syntaxErrors).toEqual([])
  })

  it('граничные и смежные пропуски сохраняют инвариант segments.length === blanks.length + 1', () => {
    const parsed = parseFillBlanksText('[A][B]')

    expect(parsed.segments).toEqual(['', '', ''])
    expect(parsed.blanks).toEqual(['A', 'B'])
    expect(parsed.syntaxErrors).toEqual([])
  })

  it('поддерживает максимум 20 пропусков и круглый путь serializeFillBlanksText', () => {
    const text = Array.from({ length: MAX_FILL_BLANKS }, (_, i) => `Слово ${i} [w${i}]`).join(' ')
    const parsed = parseFillBlanksText(text)

    expect(parsed.blanks).toHaveLength(MAX_FILL_BLANKS)
    expect(parsed.segments).toHaveLength(MAX_FILL_BLANKS + 1)
    expect(parsed.syntaxErrors).toEqual([])
    expect(serializeFillBlanksText(parsed.segments, parsed.blanks)).toBe(text)
  })

  it.each([
    ['пустые скобки', 'До [] после', 'emptyBlank'],
    ['скобки из пробелов', 'До [   ] после', 'emptyBlank'],
    ['незакрытая скобка', 'До [слово после', 'unclosedBracket'],
    ['лишняя закрывающая скобка', 'До слово] после', 'strayBracket'],
    ['вложенные скобки', 'До [слово [внутри]] после', 'nestedBracket'],
    ['перенос строки внутри пропуска', 'До [первая\nвторая] после', 'blankNewline'],
  ] as const)('%s: фиксирует синтаксическую ошибку %s и держит инвариант сегментов', (_, text, code) => {
    const parsed = parseFillBlanksText(text)

    expect(parsed.syntaxErrors.some((error) => error.code === code)).toBe(true)
    expect(parsed.segments).toHaveLength(parsed.blanks.length + 1)
  })

  it('normalizeSegmentText приравнивает \\r\\n и \\t к серверной нормализации', () => {
    expect(normalizeSegmentText('a\r\nb\tc\rd')).toBe('a\nb c d')
  })
})

describe('wrapSelectionAsBlank & unmarkBlankInText', () => {
  it('оборачивает слово, оставляя случайные крайние пробелы снаружи скобок, и ставит курсор после ]', () => {
    const text = 'Столица Франции — Париж , река — Сена.'
    // Выделение ' Париж ' с пробелами по краям
    const start = text.indexOf(' Париж ')
    const end = start + ' Париж '.length

    const result = wrapSelectionAsBlank(text, start, end, 0)

    expect(result).toEqual({
      text: 'Столица Франции — [Париж] , река — Сена.',
      selectionStart: text.indexOf('Париж') + 'Париж'.length + 2,
      selectionEnd: text.indexOf('Париж') + 'Париж'.length + 2,
      wrapped: true,
    })
  })

  it('поддерживает обратное направление выделения (start > end)', () => {
    const result = wrapSelectionAsBlank('Столица Париж', 13, 7, 0)

    expect(result.wrapped).toBe(true)
    expect(result.text).toBe('Столица [Париж]')
  })

  it('отклоняет пустое, пробельное, многострочное, со скобками, внутри пропуска и на лимите 20', () => {
    expect(wrapSelectionAsBlank('abc', 1, 1, 0)).toMatchObject({ wrapped: false, reason: 'empty' })
    expect(wrapSelectionAsBlank('a   b', 1, 4, 0)).toMatchObject({ wrapped: false, reason: 'empty' })
    expect(wrapSelectionAsBlank('a\nb', 0, 3, 0)).toMatchObject({ wrapped: false, reason: 'multiline' })
    expect(wrapSelectionAsBlank('a [b] c', 1, 5, 0)).toMatchObject({ wrapped: false, reason: 'hasBrackets' })
    expect(wrapSelectionAsBlank('a [слово] c', 3, 8, 0)).toMatchObject({ wrapped: false, reason: 'insideBlank' })
    expect(wrapSelectionAsBlank('a [слово c', 3, 8, 0)).toMatchObject({ wrapped: false, reason: 'insideBlank' })
    expect(wrapSelectionAsBlank('слово', 0, 5, MAX_FILL_BLANKS)).toMatchObject({ wrapped: false, reason: 'limitReached' })
  })

  it('unmarkBlankInText снимает разметку пропуска [слово] → слово', () => {
    const text = 'Столица [Париж] и [Сена].'
    const parsed = parseFillBlanksText(text)

    expect(unmarkBlankInText(text, parsed.spans[0]!)).toBe('Столица Париж и [Сена].')
  })
})
