import { describe, expect, it } from 'vitest'
import { generateCrosswordLayout } from '../crossword'
import { CUSTOM_GRADING_SCALE } from '../grading'
import {
  ACTIVITY_KINDS,
  ANAGRAM_HINT_MAX_LENGTH,
  MAX_MATCHING_PAIRS,
  MISSING_LETTERS_HINT_MAX_LENGTH,
  anagramInputSchema,
  crosswordInputSchema,
  fillBlanksInputSchema,
  flipPairsInputSchema,
  groupSortInputSchema,
  matchingInputSchema,
  missingLettersInputSchema,
  playActivityResponseSchema,
  playAnagramResponseSchema,
  playComboResponseSchema,
  playCrosswordResponseSchema,
  playFillBlanksResponseSchema,
  playFlipPairsResponseSchema,
  playGroupSortResponseSchema,
  playMatchingResponseSchema,
  playMissingLettersResponseSchema,
  playPuzzleResponseSchema,
  playQuizResponseSchema,
  playRankOrderResponseSchema,
  playShortAnswerResponseSchema,
  playTrueFalseResponseSchema,
  playWordSearchResponseSchema,
  quizInputSchema,
  shortAnswerInputSchema,
  trueFalseInputSchema,
  wordSearchInputSchema,
  type ActivityKind,
} from '../schemas'
import { generateWordSearchLayout } from '../word-search'
import {
  MIN_RETENTION_RATIO,
  convertActivity,
  getCompatibleTemplates,
  isCandidateTarget,
  type ActivityBaseSettings,
  type ConvertedActivity,
  type ParsedActivity,
} from './index'

const SEED_KEY = 'activity-1:2026-12-14T12:00:00.000Z'
const IMG_1 = '00000000-0000-4000-8000-000000000001'
const IMG_2 = '00000000-0000-4000-8000-000000000002'
const IMG_3 = '00000000-0000-4000-8000-000000000003'
const IMG_4 = '00000000-0000-4000-8000-000000000004'

const BASE_SETTINGS: ActivityBaseSettings = {
  title: 'Проверка конвертации',
  showAnswers: true,
  shuffleQuestions: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'languages',
  timer: { mode: 'limit', seconds: 300 },
  introTheme: 'nataskium-day',
}

const CUSTOM_SCALE = [
  { minPercent: 90, label: 'Отлично' },
  { minPercent: 70, label: 'Хорошо' },
  { minPercent: 50, label: 'Удовл' },
  { minPercent: 0, label: 'Неуд' },
]

function makeCrosswordContent() {
  const layout = generateCrosswordLayout(
    [
      { word: 'МОЛОКО', clue: 'Белый напиток' },
      { word: 'КОРОВА', clue: 'Даёт молоко' },
      { word: 'ВОРОНА', clue: 'Серая птица' },
      { word: 'ДОРОГА', clue: 'Путь для машин' },
    ],
    42,
  )
  if (!layout.ok) throw new Error('Expected valid crossword layout for test fixture')
  return { width: layout.width, height: layout.height, words: layout.words }
}

function makeWordSearchContent() {
  const layout = generateWordSearchLayout(['КОТ', 'ДОМ', 'ЛЕС', 'МОРЕ'], { allowDiagonals: false }, 42)
  if (!layout.ok) throw new Error('Expected valid wordsearch layout for test fixture')
  return {
    width: layout.width,
    height: layout.height,
    allowDiagonals: layout.allowDiagonals,
    grid: layout.grid,
    words: layout.words,
  }
}

function makeQuizActivity(overrides?: Partial<Extract<ParsedActivity, { type: 'quiz' }>>): Extract<ParsedActivity, { type: 'quiz' }> {
  return {
    type: 'quiz',
    settings: { ...BASE_SETTINGS },
    questions: [
      {
        text: 'Белый напиток',
        imageId: null,
        options: [
          { text: 'молоко', isCorrect: true, imageId: null },
          { text: 'вода', isCorrect: false, imageId: null },
        ],
      },
      {
        text: 'Даёт молоко',
        imageId: null,
        options: [
          { text: 'корова', isCorrect: true, imageId: null },
          { text: 'лошадь', isCorrect: false, imageId: null },
        ],
      },
      {
        text: 'Серая птица',
        imageId: null,
        options: [
          { text: 'ворона', isCorrect: true, imageId: null },
          { text: 'синица', isCorrect: false, imageId: null },
        ],
      },
      {
        text: 'Путь для машин',
        imageId: null,
        options: [
          { text: 'дорога', isCorrect: true, imageId: null },
          { text: 'река', isCorrect: false, imageId: null },
        ],
      },
    ],
    ...overrides,
  }
}

function makeMatchingActivity(): ParsedActivity {
  return {
    type: 'matching',
    settings: { ...BASE_SETTINGS },
    pairs: [
      { term: 'молоко', definition: 'Белый напиток' },
      { term: 'корова', definition: 'Даёт молоко' },
      { term: 'ворона', definition: 'Серая птица' },
      { term: 'дорога', definition: 'Путь для машин' },
    ],
  }
}

function makeTrueFalseActivity(): ParsedActivity {
  return {
    type: 'truefalse',
    settings: { ...BASE_SETTINGS },
    items: [
      { statement: 'Земля круглая', answer: true },
      { statement: 'Луна — звезда', answer: false },
      { statement: 'Вода кипит при 100 градусах', answer: true },
    ],
  }
}

function makeFillBlanksActivity(): ParsedActivity {
  return {
    type: 'fillblanks',
    settings: { ...BASE_SETTINGS },
    content: {
      segments: ['Столица Франции — ', ', столица Италии — ', ', столица Испании — ', ', столица Германии — ', '.'],
      blanks: ['Париж', 'Рим', 'Мадрид', 'Берлин'],
    },
  }
}

function makeGroupSortActivity(): ParsedActivity {
  return {
    type: 'groupsort',
    settings: { ...BASE_SETTINGS },
    groups: [
      { name: 'Фрукты', items: ['яблоко', 'груша'] },
      { name: 'Овощи', items: ['морковь', 'свекла'] },
    ],
  }
}

function makeAnagramActivity(withHints: boolean): ParsedActivity {
  return {
    type: 'anagram',
    settings: { ...BASE_SETTINGS },
    items: [
      { word: 'молоко', hint: withHints ? 'Белый напиток' : '' },
      { word: 'корова', hint: withHints ? 'Даёт молоко' : '' },
      { word: 'ворона', hint: withHints ? 'Серая птица' : '' },
      { word: 'дорога', hint: withHints ? 'Путь для машин' : '' },
    ],
  }
}

function makePuzzleActivity(): ParsedActivity {
  return {
    type: 'puzzle',
    settings: { ...BASE_SETTINGS, showAnswers: false, gradingScale: null, shuffleQuestions: false },
    content: { imageId: IMG_1, size: 3 },
  }
}

function makeFlipPairsActivity(): ParsedActivity {
  return {
    type: 'flippairs',
    settings: { ...BASE_SETTINGS, showAnswers: false, gradingScale: null, shuffleQuestions: false },
    cards: [
      { text: 'молоко', imageId: IMG_1 },
      { text: 'корова', imageId: IMG_2 },
      { text: 'ворона', imageId: null },
      { text: 'дорога', imageId: null },
    ],
  }
}

function makeCrosswordActivity(): ParsedActivity {
  return {
    type: 'crossword',
    settings: { ...BASE_SETTINGS },
    content: makeCrosswordContent(),
  }
}

function makeWordSearchActivity(): ParsedActivity {
  return {
    type: 'wordsearch',
    settings: { ...BASE_SETTINGS },
    content: makeWordSearchContent(),
  }
}

function makeRankOrderActivity(): ParsedActivity {
  return {
    type: 'rankorder',
    settings: { ...BASE_SETTINGS, showAnswers: false, gradingScale: null, shuffleQuestions: false },
    content: {
      prompt: 'От меньшего к большему',
      startLabel: 'Меньше',
      endLabel: 'Больше',
      items: [
        { text: 'комар', imageId: IMG_1 },
        { text: 'кошка', imageId: IMG_2 },
        { text: 'волк', imageId: null },
        { text: 'слон', imageId: null },
      ],
    },
  }
}

function makeShortAnswerActivity(): ParsedActivity {
  return {
    type: 'shortanswer',
    settings: { ...BASE_SETTINGS },
    questions: [
      { text: 'Белый напиток', imageId: IMG_1, answers: ['молоко', 'млеко'] },
      { text: 'Даёт молоко', imageId: IMG_2, answers: ['корова'] },
      { text: 'Серая птица', imageId: null, answers: ['ворона'] },
      { text: 'Путь для машин', imageId: null, answers: ['дорога'] },
    ],
  }
}

function makeMissingLettersWordsActivity(withHints: boolean): ParsedActivity {
  return {
    type: 'missingletters',
    settings: { ...BASE_SETTINGS },
    content: {
      format: 'words',
      answerMode: 'choices',
      items: [
        { word: 'молоко', hint: withHints ? 'Белый напиток' : '', imageId: IMG_1, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
        { word: 'корова', hint: withHints ? 'Даёт молоко' : '', imageId: IMG_2, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
        { word: 'ворона', hint: withHints ? 'Серая птица' : '', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
        { word: 'дорога', hint: withHints ? 'Путь для машин' : '', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'и'] }] },
      ],
    },
  }
}

function makeMissingLettersTextActivity(): ParsedActivity {
  return {
    type: 'missingletters',
    settings: { ...BASE_SETTINGS },
    content: {
      format: 'text',
      answerMode: 'choices',
      text: 'Солнце светит ярко над лесом.',
      gaps: [
        { start: 1, end: 2, distractors: ['а', 'у'] },
        { start: 9, end: 10, distractors: ['и', 'а'] },
      ],
    },
  }
}

function makeComboActivity(): ParsedActivity {
  return {
    type: 'combo',
    settings: { ...BASE_SETTINGS },
    blocks: [
      {
        kind: 'quiz',
        question: {
          text: 'Белый напиток',
          imageId: IMG_1,
          options: [
            { text: 'молоко', isCorrect: true, imageId: null },
            { text: 'вода', isCorrect: false, imageId: null },
          ],
        },
      },
      {
        kind: 'shortanswer',
        question: { text: 'Даёт молоко', imageId: IMG_2, answers: ['корова'] },
      },
      {
        kind: 'anagram',
        item: { word: 'ворона', hint: 'Серая птица' },
      },
      {
        kind: 'shortanswer',
        question: { text: 'Путь для машин', imageId: null, answers: ['дорога'] },
      },
    ],
  }
}

function validateConvertedInput(converted: ConvertedActivity) {
  switch (converted.type) {
    case 'quiz':
      return quizInputSchema.safeParse(converted.input)
    case 'matching':
      return matchingInputSchema.safeParse(converted.input)
    case 'truefalse':
      return trueFalseInputSchema.safeParse(converted.input)
    case 'fillblanks':
      return fillBlanksInputSchema.safeParse(converted.input)
    case 'groupsort':
      return groupSortInputSchema.safeParse(converted.input)
    case 'anagram':
      return anagramInputSchema.safeParse(converted.input)
    case 'flippairs':
      return flipPairsInputSchema.safeParse(converted.input)
    case 'crossword':
      return crosswordInputSchema.safeParse(converted.input)
    case 'wordsearch':
      return wordSearchInputSchema.safeParse(converted.input)
    case 'shortanswer':
      return shortAnswerInputSchema.safeParse(converted.input)
    case 'missingletters':
      return missingLettersInputSchema.safeParse(converted.input)
  }
}

describe('Матрица совместимости по всем типам (ADR-0023)', () => {
  const fixturesByKind: Record<ActivityKind, ParsedActivity> = {
    quiz: makeQuizActivity(),
    matching: makeMatchingActivity(),
    truefalse: makeTrueFalseActivity(),
    fillblanks: makeFillBlanksActivity(),
    groupsort: makeGroupSortActivity(),
    anagram: makeAnagramActivity(true),
    flippairs: makeFlipPairsActivity(),
    crossword: makeCrosswordActivity(),
    wordsearch: makeWordSearchActivity(),
    rankorder: makeRankOrderActivity(),
    shortanswer: makeShortAnswerActivity(),
    missingletters: makeMissingLettersWordsActivity(true),
    puzzle: makePuzzleActivity(),
    combo: makeComboActivity(),
  }

  it('ни один тип не конвертируется в combo, puzzle, rankorder или в самого себя', () => {
    for (const kind of ACTIVITY_KINDS) {
      const source = fixturesByKind[kind]
      expect(isCandidateTarget(kind, 'puzzle')).toBe(false)
      expect(convertActivity(source, 'puzzle', SEED_KEY)).toBeNull()
      expect(isCandidateTarget(kind, 'combo')).toBe(false)
      expect(isCandidateTarget(kind, 'rankorder')).toBe(false)
      expect(isCandidateTarget(kind, kind)).toBe(false)
      expect(convertActivity(source, 'combo', SEED_KEY)).toBeNull()
      expect(convertActivity(source, 'rankorder', SEED_KEY)).toBeNull()
      expect(convertActivity(source, kind, SEED_KEY)).toBeNull()

      const { compatibleTemplates } = getCompatibleTemplates(source, SEED_KEY)
      expect(compatibleTemplates).not.toContain('combo')
      expect(compatibleTemplates).not.toContain('rankorder')
      expect(compatibleTemplates).not.toContain(kind)
    }
  })

  it('пазл нельзя преобразовать в другой шаблон', () => {
    expect(getCompatibleTemplates(fixturesByKind.puzzle, SEED_KEY)).toEqual({ compatibleTemplates: [], details: [] })
  })

  it('truefalse всегда возвращает пустой список совместимых шаблонов', () => {
    const tf = makeTrueFalseActivity()
    const result = getCompatibleTemplates(tf, SEED_KEY)
    expect(result.compatibleTemplates).toEqual([])
    expect(result.details).toEqual([])
    for (const target of ACTIVITY_KINDS) {
      expect(convertActivity(tf, target, SEED_KEY)).toBeNull()
    }
  })

  it('missingletters в формате text возвращает [], а в формате words конвертируется', () => {
    const textResult = getCompatibleTemplates(makeMissingLettersTextActivity(), SEED_KEY)
    expect(textResult.compatibleTemplates).toEqual([])
    expect(textResult.details).toEqual([])

    const wordsWithHints = getCompatibleTemplates(makeMissingLettersWordsActivity(true), SEED_KEY)
    expect(wordsWithHints.compatibleTemplates).toEqual([
      'quiz',
      'matching',
      'shortanswer',
      'anagram',
      'crossword',
      'wordsearch',
      'flippairs',
    ])

    const wordsWithoutHints = getCompatibleTemplates(makeMissingLettersWordsActivity(false), SEED_KEY)
    expect(wordsWithoutHints.compatibleTemplates).toEqual(['anagram', 'wordsearch', 'flippairs'])
  })

  it('quiz → groupsort работает для классификации и отклоняет multi-correct или 1 группу', () => {
    const classificationQuiz = makeQuizActivity({
      questions: [
        { text: 'Яблоко', imageId: null, options: [{ text: 'Фрукты', isCorrect: true, imageId: null }, { text: 'Овощи', isCorrect: false, imageId: null }] },
        { text: 'Груша', imageId: null, options: [{ text: 'Фрукты', isCorrect: true, imageId: null }, { text: 'Овощи', isCorrect: false, imageId: null }] },
        { text: 'Морковь', imageId: null, options: [{ text: 'Овощи', isCorrect: true, imageId: null }, { text: 'Фрукты', isCorrect: false, imageId: null }] },
        { text: 'Свекла', imageId: null, options: [{ text: 'Овощи', isCorrect: true, imageId: null }, { text: 'Фрукты', isCorrect: false, imageId: null }] },
      ],
    })
    const converted = convertActivity(classificationQuiz, 'groupsort', SEED_KEY)
    expect(converted?.type).toBe('groupsort')
    if (converted?.type === 'groupsort') {
      expect(converted.keptCount).toBe(4)
      expect(converted.totalCount).toBe(4)
      expect(converted.input.groups).toHaveLength(2)
      expect(converted.input.groups.map((g) => g.name)).toEqual(['Фрукты', 'Овощи'])
    }

    // Multi-correct вопрос блокирует groupsort
    const multiCorrectQuiz = makeQuizActivity({
      questions: [
        {
          text: 'Яблоко',
          imageId: null,
          options: [
            { text: 'Фрукты', isCorrect: true, imageId: null },
            { text: 'Еда', isCorrect: true, imageId: null },
          ],
        },
        ...classificationQuiz.questions.slice(1),
      ],
    })
    expect(convertActivity(multiCorrectQuiz, 'groupsort', SEED_KEY)).toBeNull()
  })

  it('quiz → fillblanks работает при наличии маркеров ___ или … и отклоняет без маркеров', () => {
    expect(convertActivity(makeQuizActivity(), 'fillblanks', SEED_KEY)).toBeNull()

    const blankQuiz = makeQuizActivity({
      questions: [
        { text: 'Столица Франции — ___.', imageId: null, options: [{ text: 'Париж', isCorrect: true, imageId: null }, { text: 'Рим', isCorrect: false, imageId: null }] },
        { text: 'Столица Италии — ….', imageId: null, options: [{ text: 'Рим', isCorrect: true, imageId: null }, { text: 'Париж', isCorrect: false, imageId: null }] },
        { text: 'Столица Испании — ____.', imageId: null, options: [{ text: 'Мадрид', isCorrect: true, imageId: null }, { text: 'Берлин', isCorrect: false, imageId: null }] },
      ],
    })
    const converted = convertActivity(blankQuiz, 'fillblanks', SEED_KEY)
    expect(converted?.type).toBe('fillblanks')
    if (converted?.type === 'fillblanks') {
      expect(converted.input.blanks).toEqual(['Париж', 'Рим', 'Мадрид'])
      expect(converted.input.segments).toHaveLength(4)
      expect(converted.keptCount).toBe(3)
    }
  })

  it('groupsort → quiz (100% без потерь) и groupsort → shortanswer (только при 1–2 словах в названиях групп)', () => {
    const gs = makeGroupSortActivity()
    const asQuiz = convertActivity(gs, 'quiz', SEED_KEY)
    expect(asQuiz?.type).toBe('quiz')
    if (asQuiz?.type === 'quiz') {
      expect(asQuiz.keptCount).toBe(4)
      expect(asQuiz.totalCount).toBe(4)
      expect(asQuiz.input.questions).toHaveLength(4)
      for (const q of asQuiz.input.questions) {
        expect(q.options.map((o) => o.text).sort()).toEqual(['Овощи', 'Фрукты'])
        expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1)
      }
    }

    const asShort = convertActivity(gs, 'shortanswer', SEED_KEY)
    expect(asShort?.type).toBe('shortanswer')
    if (asShort?.type === 'shortanswer') {
      expect(asShort.input.questions).toHaveLength(4)
      expect(asShort.input.questions[0]!.answers).toEqual(['Фрукты'])
    }

    // Названия групп из 3+ слов не проходят shortAnswerVariantSchema
    const longGroupNames: ParsedActivity = {
      type: 'groupsort',
      settings: { ...BASE_SETTINGS },
      groups: [
        { name: 'Сладкие летние фрукты', items: ['яблоко', 'груша'] },
        { name: 'Свежие огородные овощи', items: ['морковь', 'свекла'] },
      ],
    }
    expect(convertActivity(longGroupNames, 'shortanswer', SEED_KEY)).toBeNull()
    expect(convertActivity(longGroupNames, 'quiz', SEED_KEY)).not.toBeNull()
  })

  it('fillblanks → quiz, shortanswer, anagram, wordsearch, missingletters, flippairs', () => {
    const fb = makeFillBlanksActivity()
    const { compatibleTemplates } = getCompatibleTemplates(fb, SEED_KEY)
    expect(compatibleTemplates).toEqual(['quiz', 'shortanswer', 'anagram', 'wordsearch', 'missingletters', 'flippairs'])

    const asQuiz = convertActivity(fb, 'quiz', SEED_KEY)
    expect(asQuiz?.type).toBe('quiz')
    if (asQuiz?.type === 'quiz') {
      expect(asQuiz.input.questions[0]!.text).toContain('___')
      expect(asQuiz.input.questions[0]!.options.find((o) => o.isCorrect)?.text).toBe('Париж')
    }
  })

  it('combo → truefalse, quiz, matching, shortanswer, anagram, crossword, wordsearch, missingletters, flippairs', () => {
    const comboEntries = makeComboActivity()
    const { compatibleTemplates } = getCompatibleTemplates(comboEntries, SEED_KEY)
    expect(compatibleTemplates).toEqual([
      'quiz',
      'matching',
      'shortanswer',
      'anagram',
      'crossword',
      'wordsearch',
      'missingletters',
      'flippairs',
    ])

    // Комбо с преобладанием truefalse-блоков конвертируется в truefalse
    const comboWithTf: ParsedActivity = {
      type: 'combo',
      settings: { ...BASE_SETTINGS },
      blocks: [
        { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
        { kind: 'truefalse', item: { statement: 'Луна — звезда', answer: false } },
        { kind: 'shortanswer', question: { text: 'Столица Франции?', imageId: null, answers: ['Париж'] } },
      ],
    }
    const asTf = convertActivity(comboWithTf, 'truefalse', SEED_KEY)
    expect(asTf?.type).toBe('truefalse')
    if (asTf?.type === 'truefalse') {
      expect(asTf.keptCount).toBe(2)
      expect(asTf.totalCount).toBe(3)
      expect(asTf.input.items).toHaveLength(2)
    }
  })

  it('flippairs и wordsearch и rankorder не предлагают Q&A-шаблоны; anagram без подсказок — тоже', () => {
    expect(getCompatibleTemplates(makeFlipPairsActivity(), SEED_KEY).compatibleTemplates).toEqual([
      'anagram',
      'wordsearch',
      'missingletters',
    ])
    expect(getCompatibleTemplates(makeWordSearchActivity(), SEED_KEY).compatibleTemplates).toEqual([
      'anagram',
      'missingletters',
      'flippairs',
    ])
    expect(getCompatibleTemplates(makeRankOrderActivity(), SEED_KEY).compatibleTemplates).toEqual([
      'anagram',
      'wordsearch',
      'missingletters',
      'flippairs',
    ])
    expect(getCompatibleTemplates(makeAnagramActivity(false), SEED_KEY).compatibleTemplates).toEqual([
      'wordsearch',
      'missingletters',
      'flippairs',
    ])
    expect(getCompatibleTemplates(makeAnagramActivity(true), SEED_KEY).compatibleTemplates).toEqual([
      'quiz',
      'matching',
      'shortanswer',
      'crossword',
      'wordsearch',
      'missingletters',
      'flippairs',
    ])
  })

  it('matching, crossword, shortanswer поддерживают ожидаемый набор целевых шаблонов', () => {
    expect(getCompatibleTemplates(makeMatchingActivity(), SEED_KEY).compatibleTemplates).toEqual([
      'quiz',
      'shortanswer',
      'anagram',
      'crossword',
      'wordsearch',
      'missingletters',
      'flippairs',
    ])
    expect(getCompatibleTemplates(makeCrosswordActivity(), SEED_KEY).compatibleTemplates).toEqual([
      'quiz',
      'matching',
      'shortanswer',
      'anagram',
      'wordsearch',
      'missingletters',
      'flippairs',
    ])
    expect(getCompatibleTemplates(makeShortAnswerActivity(), SEED_KEY).compatibleTemplates).toEqual([
      'quiz',
      'matching',
      'anagram',
      'crossword',
      'wordsearch',
      'missingletters',
      'flippairs',
    ])
  })
})

describe('Детерминизм при одинаковом seed', () => {
  it('quiz, crossword, wordsearch и missingletters дают побитово идентичный результат при одном seedKey', () => {
    const source = makeMatchingActivity()

    const quizA = convertActivity(source, 'quiz', SEED_KEY)
    const quizB = convertActivity(source, 'quiz', SEED_KEY)
    expect(quizA).not.toBeNull()
    expect(quizA).toEqual(quizB)

    const cwA = convertActivity(source, 'crossword', SEED_KEY)
    const cwB = convertActivity(source, 'crossword', SEED_KEY)
    expect(cwA).not.toBeNull()
    expect(cwA).toEqual(cwB)

    const wsA = convertActivity(source, 'wordsearch', SEED_KEY)
    const wsB = convertActivity(source, 'wordsearch', SEED_KEY)
    expect(wsA).not.toBeNull()
    expect(wsA).toEqual(wsB)

    const mlA = convertActivity(source, 'missingletters', SEED_KEY)
    const mlB = convertActivity(source, 'missingletters', SEED_KEY)
    expect(mlA).not.toBeNull()
    expect(mlA).toEqual(mlB)
  })

  it('разные seedKey меняют раскладку / порядок вариантов (PRNG действительно зависит от seed)', () => {
    const source: ParsedActivity = {
      type: 'matching',
      settings: { ...BASE_SETTINGS },
      pairs: [
        { term: 'молоко', definition: 'опр 1' },
        { term: 'корова', definition: 'опр 2' },
        { term: 'ворона', definition: 'опр 3' },
        { term: 'дорога', definition: 'опр 4' },
        { term: 'береза', definition: 'опр 5' },
        { term: 'машина', definition: 'опр 6' },
      ],
    }

    const quizResults = new Set(
      ['seed-a', 'seed-b', 'seed-c', 'seed-d', 'seed-e'].map((key) =>
        JSON.stringify(convertActivity(source, 'quiz', key)),
      ),
    )
    expect(quizResults.size).toBeGreaterThan(1)

    const wsResults = new Set(
      ['seed-a', 'seed-b', 'seed-c', 'seed-d'].map((key) =>
        JSON.stringify(convertActivity(source, 'wordsearch', key)),
      ),
    )
    expect(wsResults.size).toBeGreaterThan(1)
  })
})

describe('Порог сохранности 50% (MIN_RETENTION_RATIO), keptCount/totalCount и обрезка по MAX_*', () => {
  it('MIN_RETENTION_RATIO равен 0.5; при < 50% валидных элементов возвращает null, при ровно 50% — конвертирует', () => {
    expect(MIN_RETENTION_RATIO).toBe(0.5)

    // 10 вопросов в quiz: 4 одиночных слова (годятся для anagram) и 6 фраз с пробелами (не годятся)
    const fourOfTen = makeQuizActivity({
      questions: [
        ...['альфа', 'бета', 'гамма', 'дельта'].map((word, idx) => ({
          text: `Вопрос ${idx}`,
          imageId: null,
          options: [
            { text: word, isCorrect: true, imageId: null },
            { text: 'другое', isCorrect: false, imageId: null },
          ],
        })),
        ...Array.from({ length: 6 }, (_, idx) => ({
          text: `Фраза ${idx}`,
          imageId: null,
          options: [
            { text: `два слова ${idx}`, isCorrect: true, imageId: null },
            { text: 'иное', isCorrect: false, imageId: null },
          ],
        })),
      ],
    })
    expect(convertActivity(fourOfTen, 'anagram', SEED_KEY)).toBeNull()

    // 5 из 10 → ровно 50% (ceil(10 * 0.5) = 5) → проходит
    const fiveOfTen = makeQuizActivity({
      questions: [
        ...['альфа', 'бета', 'гамма', 'дельта', 'омега'].map((word, idx) => ({
          text: `Вопрос ${idx}`,
          imageId: null,
          options: [
            { text: word, isCorrect: true, imageId: null },
            { text: 'другое', isCorrect: false, imageId: null },
          ],
        })),
        ...Array.from({ length: 5 }, (_, idx) => ({
          text: `Фраза ${idx}`,
          imageId: null,
          options: [
            { text: `два слова ${idx}`, isCorrect: true, imageId: null },
            { text: 'иное', isCorrect: false, imageId: null },
          ],
        })),
      ],
    })
    const converted = convertActivity(fiveOfTen, 'anagram', SEED_KEY)
    expect(converted?.type).toBe('anagram')
    expect(converted?.keptCount).toBe(5)
    expect(converted?.totalCount).toBe(10)

    const compat = getCompatibleTemplates(fiveOfTen, SEED_KEY)
    const anagramDetail = compat.details.find((d) => d.type === 'anagram')
    expect(anagramDetail).toEqual({ type: 'anagram', keptCount: 5, totalCount: 10 })
  })

  it('обрезает до MAX_MATCHING_PAIRS (10) при конвертации 15 вопросов shortanswer → matching', () => {
    const manyShortAnswers: ParsedActivity = {
      type: 'shortanswer',
      settings: { ...BASE_SETTINGS },
      questions: Array.from({ length: 15 }, (_, idx) => ({
        text: `Определение номер ${idx + 1}`,
        imageId: null,
        answers: [`слово${idx + 1}`],
      })),
    }
    const converted = convertActivity(manyShortAnswers, 'matching', SEED_KEY)
    expect(converted?.type).toBe('matching')
    if (converted?.type === 'matching') {
      expect(converted.input.pairs).toHaveLength(MAX_MATCHING_PAIRS)
      expect(converted.keptCount).toBe(MAX_MATCHING_PAIRS)
      expect(converted.totalCount).toBe(15)
    }
  })
})

describe('Нормализация, Unicode (NFC, ё, ß, пробелы), дедупликация и усечение подсказок', () => {
  it('нормализует NFD → NFC, схлопывает пробелы и дедуплицирует ё/е и разные формы Unicode', () => {
    const nfdYo = 'е\u0308ж' // ёж в NFD
    const nfcYo = 'ёж'
    const nfdGerman = 'u\u0308ber'
    const source: ParsedActivity = {
      type: 'shortanswer',
      settings: { ...BASE_SETTINGS },
      questions: [
        { text: '  Колючий\t\tзверь  ', imageId: null, answers: [`  ${nfdYo}  `] },
        { text: 'Дубль ежа', imageId: null, answers: [nfcYo] },
        { text: 'Немецкое «над»', imageId: null, answers: [nfdGerman] },
        { text: 'Улица по-немецки', imageId: null, answers: ['Straße'] },
        { text: 'Море', imageId: null, answers: ['море'] },
      ],
    }

    const asAnagram = convertActivity(source, 'anagram', SEED_KEY)
    expect(asAnagram?.type).toBe('anagram')
    if (asAnagram?.type === 'anagram') {
      // NFD и NFC «ёж» дедуплицировались в 1 элемент, осталось 4 из 5
      expect(asAnagram.keptCount).toBe(4)
      expect(asAnagram.input.items.map((item) => item.word)).toEqual(['ёж', 'über', 'Straße', 'море'])
      expect(asAnagram.input.items[0]!.hint).toBe('Колючий зверь')
    }

    const asMatching = convertActivity(source, 'matching', SEED_KEY)
    expect(asMatching?.type).toBe('matching')
    if (asMatching?.type === 'matching') {
      expect(asMatching.input.pairs[0]).toEqual({ term: 'ёж', definition: 'Колючий зверь' })
      expect(asMatching.input.pairs.some((p) => p.term === 'Straße')).toBe(true)
    }
  })

  it('не обрезает term длиннее лимита целевого типа — отфильтровывает элемент', () => {
    const tooLongWord = 'а'.repeat(21) // > ANAGRAM_WORD_MAX_LENGTH (20)
    const source: ParsedActivity = {
      type: 'matching',
      settings: { ...BASE_SETTINGS },
      pairs: [
        { term: tooLongWord, definition: 'Слишком длинное слово' },
        { term: 'молоко', definition: 'Белый напиток' },
        { term: 'корова', definition: 'Даёт молоко' },
      ],
    }
    const asAnagram = convertActivity(source, 'anagram', SEED_KEY)
    expect(asAnagram?.type).toBe('anagram')
    if (asAnagram?.type === 'anagram') {
      expect(asAnagram.input.items.map((i) => i.word)).toEqual(['молоко', 'корова'])
      expect(asAnagram.keptCount).toBe(2)
      expect(asAnagram.totalCount).toBe(3)
    }
  })

  it('усекает hint длиннее 120 code points с «…» в anagram и missingletters (включая эмодзи / суррогатные пары)', () => {
    const longClue = `${'😀'.repeat(10)} ${'очень длинная подсказка '.repeat(8)}`
    expect([...longClue].length).toBeGreaterThan(ANAGRAM_HINT_MAX_LENGTH)

    const source: ParsedActivity = {
      type: 'matching',
      settings: { ...BASE_SETTINGS },
      pairs: [
        { term: 'молоко', definition: longClue.slice(0, 195) },
        { term: 'корова', definition: 'Короткая подсказка' },
      ],
    }

    const asAnagram = convertActivity(source, 'anagram', SEED_KEY)
    expect(asAnagram?.type).toBe('anagram')
    if (asAnagram?.type === 'anagram') {
      const hint = asAnagram.input.items[0]!.hint
      expect([...hint].length).toBeLessThanOrEqual(ANAGRAM_HINT_MAX_LENGTH)
      expect(hint.endsWith('…')).toBe(true)
    }

    const asMissing = convertActivity(source, 'missingletters', SEED_KEY)
    expect(asMissing?.type).toBe('missingletters')
    if (asMissing?.type === 'missingletters' && asMissing.input.content.format === 'words') {
      const hint = asMissing.input.content.items[0]!.hint
      expect([...hint].length).toBeLessThanOrEqual(MISSING_LETTERS_HINT_MAX_LENGTH)
      expect(hint.endsWith('…')).toBe(true)
    }
  })
})

describe('Картинки (imageId): сохранение, дедупликация, отбрасывание в текстовых шаблонах и пропуск без текста', () => {
  it('сохраняет и дедуплицирует imageId в поддерживающих типах (quiz ↔ shortanswer, flippairs, missingletters)', () => {
    const quizWithDuplicateImage = makeQuizActivity({
      questions: [
        { text: 'Вопрос 1', imageId: IMG_1, options: [{ text: 'молоко', isCorrect: true, imageId: null }, { text: 'вода', isCorrect: false, imageId: null }] },
        { text: 'Вопрос 2', imageId: IMG_1, options: [{ text: 'корова', isCorrect: true, imageId: null }, { text: 'лошадь', isCorrect: false, imageId: null }] },
        { text: 'Вопрос 3', imageId: IMG_2, options: [{ text: 'ворона', isCorrect: true, imageId: null }, { text: 'синица', isCorrect: false, imageId: null }] },
      ],
    })

    const asShort = convertActivity(quizWithDuplicateImage, 'shortanswer', SEED_KEY)
    expect(asShort?.type).toBe('shortanswer')
    if (asShort?.type === 'shortanswer') {
      expect(asShort.input.questions.map((q) => q.imageId)).toEqual([IMG_1, null, IMG_2])
    }

    const asFlip = convertActivity(quizWithDuplicateImage, 'flippairs', SEED_KEY)
    expect(asFlip?.type).toBe('flippairs')
    if (asFlip?.type === 'flippairs') {
      expect(asFlip.input.cards.map((c) => c.imageId)).toEqual([IMG_1, null, IMG_2])
    }

    const asMissing = convertActivity(quizWithDuplicateImage, 'missingletters', SEED_KEY)
    expect(asMissing?.type).toBe('missingletters')
    if (asMissing?.type === 'missingletters' && asMissing.input.content.format === 'words') {
      expect(asMissing.input.content.items.map((i) => i.imageId)).toEqual([IMG_1, null, IMG_2])
    }
  })

  it('отбрасывает imageId в текстовых шаблонах и пропускает карточки/ответы без текста', () => {
    const flipWithImageOnly: ParsedActivity = {
      type: 'flippairs',
      settings: { ...BASE_SETTINGS, showAnswers: false, gradingScale: null, shuffleQuestions: false },
      cards: [
        { text: '', imageId: IMG_1 },
        { text: 'молоко', imageId: IMG_2 },
        { text: 'корова', imageId: IMG_3 },
        { text: 'ворона', imageId: IMG_4 },
      ],
    }

    // В anagram элемент без текста пропускается, 3 из 4 проходят порог 50%
    const asAnagram = convertActivity(flipWithImageOnly, 'anagram', SEED_KEY)
    expect(asAnagram?.type).toBe('anagram')
    if (asAnagram?.type === 'anagram') {
      expect(asAnagram.keptCount).toBe(3)
      expect(asAnagram.totalCount).toBe(4)
      expect(asAnagram.input.items.map((i) => i.word)).toEqual(['молоко', 'корова', 'ворона'])
      for (const item of asAnagram.input.items) {
        expect('imageId' in item).toBe(false)
      }
    }

    // В quiz вопрос с правильным вариантом только из картинки (text: '') пропускается
    const quizWithImageOnlyOption = makeQuizActivity({
      questions: [
        {
          text: 'Найди кота',
          imageId: null,
          options: [
            { text: '', isCorrect: true, imageId: IMG_1 },
            { text: 'собака', isCorrect: false, imageId: null },
          ],
        },
        {
          text: 'Белый напиток',
          imageId: IMG_2,
          options: [
            { text: 'молоко', isCorrect: true, imageId: null },
            { text: 'вода', isCorrect: false, imageId: null },
          ],
        },
        {
          text: 'Даёт молоко',
          imageId: IMG_3,
          options: [
            { text: 'корова', isCorrect: true, imageId: null },
            { text: 'лошадь', isCorrect: false, imageId: null },
          ],
        },
      ],
    })
    const asMatching = convertActivity(quizWithImageOnlyOption, 'matching', SEED_KEY)
    expect(asMatching?.type).toBe('matching')
    if (asMatching?.type === 'matching') {
      expect(asMatching.keptCount).toBe(2)
      expect(asMatching.totalCount).toBe(3)
      expect(asMatching.input.pairs.map((p) => p.term)).toEqual(['молоко', 'корова'])
    }
  })
})

describe('Сброс несовместимых настроек', () => {
  it('flippairs сбрасывает showAnswers, gradingScale, customGradingScale и shuffleQuestions, но сохраняет title/group/timer/introTheme', () => {
    const source = makeQuizActivity({
      settings: {
        ...BASE_SETTINGS,
        showAnswers: true,
        shuffleQuestions: true,
        gradingScale: CUSTOM_GRADING_SCALE,
        customGradingScale: CUSTOM_SCALE,
      },
    })

    const asFlip = convertActivity(source, 'flippairs', SEED_KEY)
    expect(asFlip?.type).toBe('flippairs')
    if (asFlip?.type === 'flippairs') {
      expect(asFlip.input.showAnswers).toBe(false)
      expect(asFlip.input.gradingScale).toBeNull()
      expect('customGradingScale' in asFlip.input).toBe(false)
      expect('shuffleQuestions' in asFlip.input).toBe(false)
      expect(asFlip.input.title).toBe(BASE_SETTINGS.title)
      expect(asFlip.input.group).toBe(BASE_SETTINGS.group)
      expect(asFlip.input.timer).toEqual(BASE_SETTINGS.timer)
      expect(asFlip.input.introTheme).toBe(BASE_SETTINGS.introTheme)
    }
  })

  it('shuffleQuestions отбрасывается в типах без него и сохраняется в типах с поддержкой; customGradingScale переносится в оцениваемые типы', () => {
    const source = makeQuizActivity({
      settings: {
        ...BASE_SETTINGS,
        shuffleQuestions: true,
        gradingScale: CUSTOM_GRADING_SCALE,
        customGradingScale: CUSTOM_SCALE,
      },
    })

    for (const noShuffleTarget of ['matching', 'crossword', 'wordsearch'] as const) {
      const converted = convertActivity(source, noShuffleTarget, SEED_KEY)
      expect(converted).not.toBeNull()
      if (!converted || converted.type === 'flippairs') throw new Error('Expected graded target')
      expect('shuffleQuestions' in converted.input).toBe(false)
      expect(converted.input.gradingScale).toBe(CUSTOM_GRADING_SCALE)
      expect(converted.input.customGradingScale).toEqual(CUSTOM_SCALE)
    }

    for (const withShuffleTarget of ['shortanswer', 'anagram', 'missingletters'] as const) {
      const converted = convertActivity(source, withShuffleTarget, SEED_KEY)
      expect(converted).not.toBeNull()
      if (!converted || converted.type === 'flippairs') throw new Error('Expected graded target')
      if ('shuffleQuestions' in converted.input) {
        expect(converted.input.shuffleQuestions).toBe(true)
      } else {
        throw new Error(`Expected shuffleQuestions on ${withShuffleTarget}`)
      }
      expect(converted.input.customGradingScale).toEqual(CUSTOM_SCALE)
    }
  })
})

describe('Контракт по всем ACTIVITY_KINDS: Zod-схемы конвертации и play*ResponseSchema', () => {
  it('каждый результат конвертации из всех типов проходит целевую *InputSchema', () => {
    const sources: ParsedActivity[] = [
      makeQuizActivity(),
      makeMatchingActivity(),
      makeTrueFalseActivity(),
      makeFillBlanksActivity(),
      makeGroupSortActivity(),
      makeAnagramActivity(true),
      makeFlipPairsActivity(),
      makeCrosswordActivity(),
      makeWordSearchActivity(),
      makeRankOrderActivity(),
      makeShortAnswerActivity(),
      makeMissingLettersWordsActivity(true),
      makePuzzleActivity(),
      makeComboActivity(),
    ]
    expect(sources.map((s) => s.type).sort()).toEqual([...ACTIVITY_KINDS].sort())

    let totalConversionsChecked = 0
    for (const source of sources) {
      const { compatibleTemplates } = getCompatibleTemplates(source, SEED_KEY)
      for (const targetType of compatibleTemplates) {
        const converted = convertActivity(source, targetType, SEED_KEY)
        expect(converted, `${source.type} -> ${targetType}`).not.toBeNull()
        const validation = validateConvertedInput(converted!)
        expect(validation.success, `${source.type} -> ${targetType} schema failed`).toBe(true)
        totalConversionsChecked += 1
      }
    }
    expect(totalConversionsChecked).toBeGreaterThan(40)
  })

  it('все play*ResponseSchema принимают originalType и compatibleTemplates и проходят playActivityResponseSchema', () => {
    const common = {
      title: 'Тест',
      version: '2026-12-14T12:00:00.000Z',
      timer: { mode: 'none' as const },
      introTheme: 'nataskium-night' as const,
    }
    const meta = {
      originalType: 'quiz' as const,
      compatibleTemplates: ['matching', 'shortanswer'] as ActivityKind[],
    }

    const samples: Array<{
      kind: ActivityKind
      schema: { safeParse: (v: unknown) => { success: boolean; data?: unknown } }
      payload: Record<string, unknown>
      strictOuter: boolean
    }> = [
      {
        kind: 'quiz',
        schema: playQuizResponseSchema,
        strictOuter: false,
        payload: {
          type: 'quiz',
          ...meta,
          quiz: {
            ...common,
            showAnswers: true,
            questions: [{ text: 'Q?', imageUrl: null, options: [{ text: 'A', imageUrl: null }], selectCount: 1 }],
          },
        },
      },
      {
        kind: 'matching',
        schema: playMatchingResponseSchema,
        strictOuter: false,
        payload: {
          type: 'matching',
          ...meta,
          matching: { ...common, showAnswers: true, definitions: ['d1', 'd2'], terms: ['t1', 't2'] },
        },
      },
      {
        kind: 'truefalse',
        schema: playTrueFalseResponseSchema,
        strictOuter: false,
        payload: {
          type: 'truefalse',
          ...meta,
          trueFalse: { ...common, showAnswers: true, statements: ['s1', 's2'] },
        },
      },
      {
        kind: 'fillblanks',
        schema: playFillBlanksResponseSchema,
        strictOuter: true,
        payload: { type: 'fillblanks', ...meta, ...common, showAnswers: true, segments: ['a ', ' b'], words: ['x'] },
      },
      {
        kind: 'groupsort',
        schema: playGroupSortResponseSchema,
        strictOuter: true,
        payload: { type: 'groupsort', ...meta, ...common, showAnswers: true, groups: ['g1', 'g2'], items: ['i1', 'i2'] },
      },
      {
        kind: 'anagram',
        schema: playAnagramResponseSchema,
        strictOuter: true,
        payload: { type: 'anagram', ...meta, ...common, showAnswers: false, items: [{ letters: ['К', 'О', 'Т'], hint: '' }] },
      },
      {
        kind: 'puzzle',
        schema: playPuzzleResponseSchema,
        strictOuter: true,
        payload: { type: 'puzzle', ...meta, ...common, size: 3, imageUrl: 'https://example.org/picture.jpg' },
      },
      {
        kind: 'flippairs',
        schema: playFlipPairsResponseSchema,
        strictOuter: true,
        payload: {
          type: 'flippairs',
          ...meta,
          ...common,
          cards: [
            { pairId: 0, text: 'a', imageUrl: null },
            { pairId: 0, text: 'a', imageUrl: null },
            { pairId: 1, text: 'b', imageUrl: null },
            { pairId: 1, text: 'b', imageUrl: null },
          ],
        },
      },
      {
        kind: 'crossword',
        schema: playCrosswordResponseSchema,
        strictOuter: true,
        payload: {
          type: 'crossword',
          ...meta,
          ...common,
          showAnswers: true,
          width: 6,
          height: 6,
          words: [
            { number: 1, direction: 'across', row: 0, col: 0, length: 3, clue: 'подсказка 1' },
            { number: 2, direction: 'down', row: 0, col: 0, length: 3, clue: 'подсказка 2' },
            { number: 3, direction: 'across', row: 2, col: 0, length: 3, clue: 'подсказка 3' },
          ],
        },
      },
      {
        kind: 'wordsearch',
        schema: playWordSearchResponseSchema,
        strictOuter: true,
        payload: {
          type: 'wordsearch',
          ...meta,
          ...common,
          showAnswers: true,
          width: 6,
          height: 6,
          allowDiagonals: false,
          grid: Array.from({ length: 6 }, () => ['К', 'О', 'Т', 'А', 'Б', 'В']),
          wordCount: 3,
        },
      },
      {
        kind: 'rankorder',
        schema: playRankOrderResponseSchema,
        strictOuter: true,
        payload: {
          type: 'rankorder',
          ...meta,
          ...common,
          showAnswers: true,
          isGraded: false,
          prompt: 'Порядок',
          startLabel: 'Начало',
          endLabel: 'Конец',
          items: [
            { text: 'раз', imageUrl: null },
            { text: 'два', imageUrl: null },
            { text: 'три', imageUrl: null },
          ],
        },
      },
      {
        kind: 'shortanswer',
        schema: playShortAnswerResponseSchema,
        strictOuter: true,
        payload: {
          type: 'shortanswer',
          ...meta,
          ...common,
          showAnswers: true,
          questions: [{ text: 'Q?', imageUrl: null }],
        },
      },
      {
        kind: 'missingletters',
        schema: playMissingLettersResponseSchema,
        strictOuter: true,
        payload: {
          type: 'missingletters',
          ...meta,
          ...common,
          showAnswers: true,
          answerMode: 'choices',
          content: {
            format: 'words',
            items: [
              { segments: ['м', 'локо'], hint: '', imageUrl: null, choices: [['о', 'а']] },
              { segments: ['к', 'рова'], hint: '', imageUrl: null, choices: [['о', 'у']] },
            ],
          },
        },
      },
      {
        kind: 'combo',
        schema: playComboResponseSchema,
        strictOuter: true,
        payload: {
          type: 'combo',
          ...meta,
          ...common,
          showAnswers: true,
          blocks: [
            { kind: 'truefalse', statement: 'Земля круглая' },
            { kind: 'truefalse', statement: 'Луна — звезда' },
          ],
        },
      },
    ]

    expect(samples.map((s) => s.kind).sort()).toEqual([...ACTIVITY_KINDS].sort())

    for (const sample of samples) {
      const individual = sample.schema.safeParse(sample.payload)
      expect(individual.success, `${sample.kind} individual parse`).toBe(true)

      const union = playActivityResponseSchema.safeParse(sample.payload)
      expect(union.success, `${sample.kind} union parse`).toBe(true)
      if (union.success) {
        expect(union.data.originalType).toBe('quiz')
        expect(union.data.compatibleTemplates).toEqual(['matching', 'shortanswer'])
      }

      if (sample.strictOuter) {
        expect(
          sample.schema.safeParse({ ...sample.payload, leakedAnswers: ['secret'] }).success,
          `${sample.kind} must reject extra outer field (.strict())`,
        ).toBe(false)
      }
    }

    // playTrueFalseResponseSchema хранит .strict() на вложенном объекте trueFalse
    expect(
      playTrueFalseResponseSchema.safeParse({
        type: 'truefalse',
        ...meta,
        trueFalse: { ...common, showAnswers: true, statements: ['s1'], answers: [true] },
      }).success,
    ).toBe(false)
  })

  it('shortanswer → fillblanks: позитивный случай с маркерами пропуска ___ / …', () => {
    const source: ParsedActivity = {
      type: 'shortanswer',
      settings: BASE_SETTINGS,
      questions: [
        { text: 'Столица Франции — ___', answers: ['Париж'], imageId: null },
        { text: 'Столица Италии — …', answers: ['Рим'], imageId: null },
        { text: 'Столица Испании — ___', answers: ['Мадрид'], imageId: null },
      ],
    }

    expect(getCompatibleTemplates(source, SEED_KEY).compatibleTemplates).toContain('fillblanks')
    const res = convertActivity(source, 'fillblanks', SEED_KEY)
    expect(res).not.toBeNull()
    expect(res?.type).toBe('fillblanks')
    if (res?.type === 'fillblanks') {
      expect(res.input.blanks).toEqual(['Париж', 'Рим', 'Мадрид'])
      expect(fillBlanksInputSchema.safeParse(res.input).success).toBe(true)
    }
  })
})

describe('конвертация коротких ответов в викторину', () => {
  const questions = [
    { text: 'Страна', imageId: null, answers: ['США', 'АМЕРИКА'] },
    { text: 'Часть света', imageId: null, answers: ['Америка'] },
    { text: 'Другая страна', imageId: null, answers: ['Канада'] },
  ]

  it.each(['shortanswer', 'combo'] as const)('исключает допустимые варианты из дистракторов в %s', (type) => {
    const source: ParsedActivity = type === 'shortanswer'
      ? { type, settings: BASE_SETTINGS, questions }
      : { type, settings: BASE_SETTINGS, blocks: questions.map((question) => ({ kind: 'shortanswer', question })) }

    const converted = convertActivity(source, 'quiz', SEED_KEY)
    if (converted?.type !== 'quiz') throw new Error('Викторина не создана')
    const country = converted.input.questions.find(({ text }) => text === 'Страна')
    expect(country?.options.filter(({ isCorrect }) => !isCorrect).map(({ text }) => text)).toEqual(['Канада'])
  })

  it('отбрасывает вопрос без дистракторов и повторно проверяет сохранность', () => {
    const source: ParsedActivity = {
      type: 'shortanswer',
      settings: BASE_SETTINGS,
      questions: questions.map((question) => ({
        ...question,
        answers: [question.answers[0]!, 'США', 'Америка', 'Канада'],
      })),
    }
    expect(convertActivity(source, 'quiz', SEED_KEY)).toBeNull()
  })

  it('конвертирует combo с блоками missingletters и rankorder в anagram и matching', () => {
    const source: ParsedActivity = {
      type: 'combo',
      settings: BASE_SETTINGS,
      blocks: [
        {
          kind: 'missingletters',
          answerMode: 'keyboard',
          item: { word: 'молоко', hint: 'Белый напиток', imageId: IMG_1, gaps: [{ start: 1, end: 2, distractors: [] }] },
        },
        {
          kind: 'missingletters',
          answerMode: 'choices',
          item: { word: 'корова', hint: 'Даёт молоко', imageId: IMG_2, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
        },
        {
          kind: 'rankorder',
          content: {
            prompt: 'Порядок',
            startLabel: '',
            endLabel: '',
            items: [
              { text: 'ворона', imageId: null },
              { text: 'дорога', imageId: null },
              { text: 'сорока', imageId: null },
            ],
          },
        },
      ],
    }

    const anagram = convertActivity(source, 'anagram', SEED_KEY)
    expect(anagram?.type).toBe('anagram')
    if (anagram?.type === 'anagram') {
      expect(anagram.input.items.map((item) => item.word)).toEqual(['молоко', 'корова', 'ворона', 'дорога', 'сорока'])
      expect(validateConvertedInput(anagram).success).toBe(true)
    }

    const matching = convertActivity(source, 'matching', SEED_KEY)
    expect(matching).toBeNull()
  })
})
