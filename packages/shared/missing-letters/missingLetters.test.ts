import { describe, expect, it } from 'vitest'
import {
  expandGapsToLetterIndices,
  extractGapAnswers,
  isLetterChar,
  isMissingLettersMatch,
  mergeLetterIndicesToGaps,
  normalizeMissingLettersAnswer,
  remapGapsOnTextEdit,
  splitByGaps,
  suggestDistractors,
  toCodePoints,
} from './index'

describe('missing-letters normalize & helpers', () => {
  it('нормализует регистр, пробелы и Unicode NFC, но строго различает ё/е, ß/ss и диакритику', () => {
    expect(normalizeMissingLettersAnswer('  О  ')).toBe('о')
    expect(isMissingLettersMatch('А', 'а')).toBe(true)
    expect(isMissingLettersMatch('й', 'и\u0306')).toBe(true)
    expect(isMissingLettersMatch('е', 'ё')).toBe(false)
    expect(isMissingLettersMatch('ss', 'ß')).toBe(false)
    expect(isMissingLettersMatch('e', 'é')).toBe(false)
    expect(isMissingLettersMatch('', 'о')).toBe(false)
  })

  it('разрезает строку на segments и извлекает правильные ответы по code points', () => {
    const gaps = [
      { start: 1, end: 2 },
      { start: 3, end: 4 },
    ]
    expect(splitByGaps('молоко', gaps)).toEqual(['м', 'л', 'ко'])
    expect(extractGapAnswers('молоко', gaps)).toEqual(['о', 'о'])

    // NFD «ё» приводится к 1 code point в NFC
    const nfd = 'бере\u0308за'
    expect(toCodePoints(nfd)).toEqual(['б', 'е', 'р', 'ё', 'з', 'а'])
    expect(extractGapAnswers(nfd, [{ start: 3, end: 4 }])).toEqual(['ё'])
  })

  it('объединяет соседние кликнутые индексы в один пропуск и разворачивает обратно', () => {
    const merged = mergeLetterIndicesToGaps([5, 1, 2, 6, 7])
    expect(merged).toEqual([
      { start: 1, end: 3 },
      { start: 5, end: 8 },
    ])
    expect(expandGapsToLetterIndices(merged)).toEqual([1, 2, 5, 6, 7])
  })

  it('распознаёт только буквы в isLetterChar', () => {
    expect(isLetterChar('ё')).toBe(true)
    expect(isLetterChar('ß')).toBe(true)
    expect(isLetterChar('é')).toBe(true)
    expect(isLetterChar(' ')).toBe(false)
    expect(isLetterChar('-')).toBe(false)
    expect(isLetterChar('5')).toBe(false)
  })

  it('переносит нетронутые пропуски при правке текста и сбрасывает затронутые', () => {
    const gaps = [
      { start: 1, end: 2, distractors: ['а'] },
      { start: 3, end: 4, distractors: ['а'] },
    ]
    // Вставили «вкусное » перед «молоко»
    const shifted = remapGapsOnTextEdit('молоко', 'вкусное молоко', gaps)
    expect(shifted).toEqual([
      { start: 9, end: 10, distractors: ['а'] },
      { start: 11, end: 12, distractors: ['а'] },
    ])

    // Изменили первую «о» — первый пропуск сброшен, второй остался
    const edited = remapGapsOnTextEdit('молоко', 'малоко', gaps)
    expect(edited).toEqual([{ start: 3, end: 4, distractors: ['а'] }])
  })
})

describe('suggestDistractors', () => {
  it('подбирает осмысленные орфографические пары для ru / en / de / fr', () => {
    expect(suggestDistractors('о', 2)).toEqual(['а', 'е'])
    expect(suggestDistractors('нн', 2)).toEqual(['н', 'мм'])
    expect(suggestDistractors('ться', 2)).toEqual(['тся', 'ца'])
    expect(suggestDistractors('ie', 2)).toEqual(['ei', 'ee'])
    expect(suggestDistractors('ß', 2)).toEqual(['ss', 's'])
    expect(suggestDistractors('é', 2)).toEqual(['è', 'e'])
  })

  it('сохраняет регистр заглавных букв и не возвращает дубликат ответа (включая ß → SS)', () => {
    expect(suggestDistractors('О', 2)).toEqual(['А', 'Е'])
    expect(suggestDistractors('При', 2)).toEqual(['Пре', 'Про'])
    const upperSs = suggestDistractors('SS', 2)
    expect(upperSs).toHaveLength(2)
    expect(upperSs.map((item) => normalizeMissingLettersAnswer(item))).not.toContain('ss')
    const unknown = suggestDistractors('бв', 2)
    expect(unknown).toHaveLength(2)
    expect(unknown.map(normalizeMissingLettersAnswer)).not.toContain('бв')
  })
})
