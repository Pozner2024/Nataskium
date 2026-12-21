import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_KINDS,
  FILL_BLANKS_ACTIVITY,
  MAX_BLANK_WORD_LENGTH,
  MAX_FILL_BLANKS,
  MAX_FILL_BLANKS_TEXT_LENGTH,
  MIN_FILL_BLANKS,
  fillBlankKey,
  fillBlanksContentSchema,
  fillBlanksInputSchema,
  fillBlanksResponseSchema,
  libraryThumbnailSchema,
  playActivityResponseSchema,
  playFillBlanksFinishInputSchema,
  playFillBlanksFinishResponseSchema,
  playFillBlanksResponseSchema,
} from './index'

function makeContent(count: number) {
  const blanks = Array.from({ length: count }, (_, i) => `слово${i}`)
  const segments = ['Начало ', ...Array.from({ length: count - 1 }, () => ' середина '), ' конец.']
  return { segments, blanks }
}

function makeFillBlanks(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Франция',
    showAnswers: true,
    gradingScale: 'five',
    ...makeContent(3),
    ...overrides,
  }
}

function issues(input: unknown) {
  const result = fillBlanksInputSchema.safeParse(input)
  return result.success ? [] : result.error.issues
}

describe('fillBlankKey', () => {
  it('нормализует NFC/NFD, регистр и пробелы', () => {
    expect(fillBlankKey('  Cafe\u0301   du   Monde  ')).toBe('café du monde')
    expect(fillBlankKey('caf\u00e9 du monde')).toBe('café du monde')
    expect(fillBlankKey('\u00a0Москва\t\n')).toBe('москва')
  })
})

describe('fillBlanksInputSchema & fillBlanksContentSchema', () => {
  it('тип задания добавлен в ACTIVITY_KINDS', () => {
    expect(FILL_BLANKS_ACTIVITY).toBe('fillblanks')
    expect(ACTIVITY_KINDS).toEqual([
      'quiz',
      'matching',
      'truefalse',
      'fillblanks',
      'groupsort',
      'anagram',
      'flippairs',
      'crossword',
      'wordsearch',
      'rankorder',
      'shortanswer',
      'missingletters',
      'puzzle',
      'combo',
    ])
  })

  it('принимает 2 и 20 пропусков, отклоняет 1 и 21', () => {
    expect(fillBlanksInputSchema.safeParse(makeFillBlanks(makeContent(MIN_FILL_BLANKS))).success).toBe(true)
    expect(fillBlanksInputSchema.safeParse(makeFillBlanks(makeContent(MAX_FILL_BLANKS))).success).toBe(true)
    expect(fillBlanksInputSchema.safeParse(makeFillBlanks(makeContent(MIN_FILL_BLANKS - 1))).success).toBe(false)
    expect(fillBlanksInputSchema.safeParse(makeFillBlanks(makeContent(MAX_FILL_BLANKS + 1))).success).toBe(false)
  })

  it('требует segments.length === blanks.length + 1', () => {
    const valid = makeContent(2)
    expect(fillBlanksContentSchema.safeParse(valid).success).toBe(true)
    expect(fillBlanksContentSchema.safeParse({ segments: ['a', 'b'], blanks: valid.blanks }).success).toBe(false)
    expect(fillBlanksContentSchema.safeParse({ segments: ['a', 'b', 'c', 'd'], blanks: valid.blanks }).success).toBe(false)
  })

  it('сохраняет граничные пробелы и переносы строк в segments, нормализует \\r\\n и \\t/\\r', () => {
    const parsed = fillBlanksInputSchema.parse(
      makeFillBlanks({
        segments: ['Text ', ' middle\r\nnext\tline ', ' end.'],
        blanks: ['one', 'two'],
      }),
    )
    expect(parsed.segments).toEqual(['Text ', ' middle\nnext line ', ' end.'])
  })

  it('разрешает пустые граничные сегменты при наличии хотя бы одного непустого', () => {
    expect(
      fillBlanksContentSchema.safeParse({
        segments: ['', ' и ', ''],
        blanks: ['первое', 'второе'],
      }).success,
    ).toBe(true)
    expect(
      fillBlanksContentSchema.safeParse({
        segments: ['   ', '\n', ''],
        blanks: ['первое', 'второе'],
      }).success,
    ).toBe(false)
  })

  it(`отклоняет суммарную длину segments > ${MAX_FILL_BLANKS_TEXT_LENGTH}, принимает ровно ${MAX_FILL_BLANKS_TEXT_LENGTH}`, () => {
    const part = 'а'.repeat(MAX_FILL_BLANKS_TEXT_LENGTH / 3)
    expect(
      fillBlanksContentSchema.safeParse({
        segments: [part, part, part],
        blanks: ['x', 'y'],
      }).success,
    ).toBe(true)
    expect(
      fillBlanksContentSchema.safeParse({
        segments: [part, part, part + 'б'],
        blanks: ['x', 'y'],
      }).success,
    ).toBe(false)
  })

  it('отклоняет дубли в blanks по регистру, пробелам и форме Unicode', () => {
    const foundCase = issues(makeFillBlanks({ segments: ['a ', ' b ', ' c'], blanks: ['Париж', '  париж '] }))
    expect(foundCase).toHaveLength(1)
    expect(foundCase[0]?.path).toEqual(['blanks', 1])
    expect(foundCase[0]?.message).toBe('Duplicate text')

    const composed = 'caf\xe9'
    const decomposed = composed.normalize('NFD')
    const foundUnicode = issues(makeFillBlanks({ segments: ['a ', ' b ', ' c'], blanks: [composed, decomposed] }))
    expect(foundUnicode).toHaveLength(1)
    expect(foundUnicode[0]?.path).toEqual(['blanks', 1])
    expect(foundUnicode[0]?.message).toBe('Duplicate text')
  })

  it('проверяет длину слова (60/61), пустое слово и запрет \\n в слове', () => {
    const at = (word: string) => makeFillBlanks({ segments: ['a ', ' b ', ' c'], blanks: [word, 'ok'] })
    expect(fillBlanksInputSchema.safeParse(at('x'.repeat(MAX_BLANK_WORD_LENGTH))).success).toBe(true)
    expect(fillBlanksInputSchema.safeParse(at('x'.repeat(MAX_BLANK_WORD_LENGTH + 1))).success).toBe(false)
    expect(fillBlanksInputSchema.safeParse(at('')).success).toBe(false)
    expect(fillBlanksInputSchema.safeParse(at('   ')).success).toBe(false)
    expect(fillBlanksInputSchema.safeParse(at('слово\nперенос')).success).toBe(false)
  })

  it('отклоняет управляющие, bidi символы и одиночные суррогаты в segments и лишние поля', () => {
    for (const bad of ['text\u0001', 'text\u202e', 'text\uD800']) {
      expect(fillBlanksContentSchema.safeParse({ segments: [bad, ' mid ', ' end'], blanks: ['a', 'b'] }).success).toBe(false)
    }
    expect(fillBlanksContentSchema.safeParse({ ...makeContent(2), extra: true }).success).toBe(false)
    expect(fillBlanksInputSchema.safeParse({ ...makeFillBlanks(), extra: true }).success).toBe(false)
  })
})

describe('response и play схемы fillblanks', () => {
  const play = {
    type: 'fillblanks',
    title: 'Франция',
    showAnswers: true,
    version: 'v1',
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    segments: ['Столица Франции — ', ', а река — ', '.'],
    words: ['Сена', 'Париж'],
  }

  it('playFillBlanksResponseSchema: плоская форма, strict отклоняет blanks', () => {
    expect(playFillBlanksResponseSchema.safeParse(play).success).toBe(true)
    expect(playActivityResponseSchema.safeParse(play).success).toBe(true)
    expect(playFillBlanksResponseSchema.safeParse({ ...play, blanks: ['Париж', 'Сена'] }).success).toBe(false)
  })

  it('fillBlanksResponseSchema: плоская форма с createdAt/updatedAt', () => {
    const res = {
      id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2c3d4e5f60',
      shareToken: 'A'.repeat(22),
      joinCode: '1234',
      title: 'Франция',
      showAnswers: true,
      gradingScale: 'five',
      group: 'other',
      timer: { mode: 'none' },
      introTheme: 'nataskium-day',
      segments: ['Столица — ', ', река — ', '.'],
      blanks: ['Париж', 'Сена'],
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
    }
    expect(fillBlanksResponseSchema.safeParse(res).success).toBe(true)
    const withoutUpdatedAt = Object.fromEntries(Object.entries(res).filter(([k]) => k !== 'updatedAt'))
    expect(fillBlanksResponseSchema.safeParse(withoutUpdatedAt).success).toBe(false)
  })

  it('playFillBlanksFinishInputSchema: null разрешён, дубли по fillBlankKey и пустые строки отклоняются', () => {
    expect(playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: ['Париж', null] }).success).toBe(true)
    expect(playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: [null, null] }).success).toBe(true)
    expect(playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: ['Париж', 'париж'] }).success).toBe(false)
    expect(playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: ['caf\xe9', 'cafe\u0301'] }).success).toBe(false)
    expect(playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: [''] }).success).toBe(false)
    expect(
      playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: ['a'.repeat(MAX_BLANK_WORD_LENGTH + 1)] }).success,
    ).toBe(false)
    expect(
      playFillBlanksFinishInputSchema.safeParse({
        version: 'v1',
        answers: Array.from({ length: MAX_FILL_BLANKS + 1 }, () => null),
      }).success,
    ).toBe(false)
    expect(playFillBlanksFinishInputSchema.safeParse({ version: 'v1', answers: [null], extra: 1 }).success).toBe(false)
  })

  it('playFillBlanksFinishResponseSchema: review опционально и содержит blanks и results', () => {
    const result = { percent: 50, grade: null, correctCount: 1, partialCount: 0, totalCount: 2 }
    expect(playFillBlanksFinishResponseSchema.safeParse({ result }).success).toBe(true)
    expect(
      playFillBlanksFinishResponseSchema.safeParse({
        result,
        review: { blanks: ['Париж', 'Сена'], results: [true, false] },
      }).success,
    ).toBe(true)
    expect(playFillBlanksFinishResponseSchema.safeParse({ result, review: { blanks: ['Париж'] } }).success).toBe(false)
  })

  it('контракт ADR-0017: все типы из ACTIVITY_KINDS присутствуют в play и thumbnail схемах', () => {
    const samples = [
      { type: 'quiz', quiz: { title: 'T', showAnswers: true, version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night', questions: [] } },
      { type: 'matching', matching: { title: 'T', showAnswers: true, version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night', definitions: [], terms: [] } },
      { type: 'truefalse', trueFalse: { title: 'T', showAnswers: true, version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night', statements: [] } },
      play,
      { type: 'groupsort', title: 'T', showAnswers: true, version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night', groups: [], items: [] },
      { type: 'anagram', title: 'T', showAnswers: true, version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night', items: [] },
      {
        type: 'flippairs',
        title: 'T',
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        cards: [
          { pairId: 0, text: 'A', imageUrl: null },
          { pairId: 1, text: 'B', imageUrl: null },
          { pairId: 0, text: 'A', imageUrl: null },
          { pairId: 1, text: 'B', imageUrl: null },
        ],
      },
      {
        type: 'crossword',
        title: 'T',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        width: 3,
        height: 3,
        words: [
          { number: 1, direction: 'across', row: 0, col: 0, length: 3, clue: 'c1' },
          { number: 2, direction: 'down', row: 0, col: 2, length: 3, clue: 'c2' },
          { number: 3, direction: 'across', row: 2, col: 0, length: 3, clue: 'c3' },
        ],
      },
      {
        type: 'wordsearch',
        title: 'T',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        width: 6,
        height: 6,
        allowDiagonals: false,
        grid: Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 'А')),
        wordCount: 3,
      },
      {
        type: 'rankorder',
        title: 'Порядок чисел',
        showAnswers: true,
        isGraded: false,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        prompt: 'Расположите числа по возрастанию',
        startLabel: 'Меньше',
        endLabel: 'Больше',
        items: [
          { text: '3', imageUrl: null },
          { text: '1', imageUrl: null },
          { text: '2', imageUrl: null },
        ],
      },
      {
        type: 'shortanswer',
        title: 'География',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        questions: [{ text: 'Столица Франции?', imageUrl: null }],
      },
      {
        type: 'missingletters',
        title: 'Пропущенные буквы',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        answerMode: 'keyboard',
        content: { format: 'text', segments: ['Д', 'м и к', 'т.'] },
      },
      {
        type: 'puzzle',
        title: 'Пазл',
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        imageUrl: 'https://example.org/picture.jpg',
        size: 3,
      },
      {
        type: 'combo',
        title: 'География',
        showAnswers: true,
        version: 'v1',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        blocks: [
          { kind: 'truefalse', statement: 'Париж находится во Франции' },
          { kind: 'shortanswer', text: 'Столица Италии?', imageUrl: null },
        ],
      },
    ]
    expect(samples.map((s) => playActivityResponseSchema.parse(s).type)).toEqual([...ACTIVITY_KINDS])

    const thumbSamples = [
      { type: 'quiz', text: 'q', imageUrl: null, options: [] },
      { type: 'matching', definitions: ['d'] },
      { type: 'truefalse', statement: 's' },
      { type: 'fillblanks', segments: ['a', 'b'], blankCount: 2 },
      { type: 'groupsort', groups: ['g1', 'g2'], itemCount: 4 },
      { type: 'anagram', letters: ['А', 'Б'], hint: 'h' },
      { type: 'flippairs', cards: [{ text: 'A', imageUrl: null }], pairCount: 2 },
      { type: 'crossword', clue: 'c1', wordCount: 3 },
      { type: 'wordsearch', previewRows: [['К', 'О', 'Т']], wordCount: 3 },
      { type: 'rankorder', prompt: 'Расположите числа', startLabel: 'Меньше', endLabel: 'Больше', itemCount: 3 },
      { type: 'shortanswer', text: 'Столица Франции?', imageUrl: null },
      { type: 'missingletters', format: 'text', segments: ['Д', 'м и к', 'т.'], hint: '', imageUrl: null, gapCount: 2 },
      { type: 'puzzle', imageUrl: 'https://example.org/picture.jpg' },
      { type: 'combo', blockKinds: ['truefalse', 'shortanswer'], blockCount: 2, previewText: 'География' },
    ]
    expect(thumbSamples.map((s) => libraryThumbnailSchema.parse(s).type)).toEqual([...ACTIVITY_KINDS])
  })
})
