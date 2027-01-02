import { createHash } from 'node:crypto'
import { extractAllMissingLettersAnswers, type ActivityKind } from '@nataskium/shared/schemas'
import { extractGapAnswers } from '@nataskium/shared/missing-letters'
import { generateWordSearchLayout, wordSearchEndCell } from '@nataskium/shared/word-search'
import { describe, expect, it, vi } from 'vitest'
import type { PrismaClient } from '../src/generated/prisma/client'
import {
  createSwitchCache,
  makeCheckAnagram,
  makeCheckAnswer,
  makeCheckCombo,
  makeCheckCrossword,
  makeCheckMissingLetters,
  makeCheckRankOrder,
  makeCheckShortAnswer,
  makeCheckTrueFalse,
  makeCheckWordSearch,
  makeFinishAnagram,
  makeFinishCombo,
  makeFinishCrossword,
  makeFinishFillBlanks,
  makeFinishGroupSort,
  makeFinishMatching,
  makeFinishMissingLetters,
  makeFinishQuiz,
  makeFinishRankOrder,
  makeFinishShortAnswer,
  makeFinishTrueFalse,
  makeFinishWordSearch,
  makeGameVersion,
  makeGetPlayActivity,
  makePlayActivityResolver,
  type PlayActivityResolver,
} from '../src/features/play'
import { makeConvertQuiz } from '../src/features/quizzes'
import { gameFingerprint } from '../src/features/play/application/quizVersion'
import { parseStoredActivityRow, type RawActivityRow } from '../src/shared/application'
import { canonicalStringify } from '../src/shared/utils'
import { createTestApp, fromIp } from './fakes/testApp'

const OWNER_ID = '00000000-0000-4000-8000-000000000001'
const ACTIVITY_ID = '00000000-0000-4000-8000-000000000010'
const OTHER_ACTIVITY_ID = '00000000-0000-4000-8000-000000000011'
const IMAGE_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_IMAGE_ID = '22222222-2222-4222-8222-222222222222'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const SECRET = 'qa-fake-hmac-secret-0123456789abcdef'
const SAVED_AT = new Date('2027-01-02T10:00:00.000Z')
const RESAVED_AT = new Date('2027-01-02T10:05:00.000Z')
const OWNER = { requesterTeacherId: OWNER_ID }

const WORDS = [
  { word: 'молоко', hint: 'Белый напиток' },
  { word: 'корова', hint: 'Даёт молоко' },
  { word: 'ворона', hint: 'Серая птица' },
  { word: 'собака', hint: 'Лает на чужих' },
]
const gapped = ({ word, hint }: (typeof WORDS)[number]) => ({
  word,
  hint,
  imageId: null,
  gaps: [{ start: 1, end: 2, distractors: ['ю', 'э'] }],
})
const quizQuestion = ({ word, hint }: (typeof WORDS)[number]) => ({
  text: hint,
  imageId: null,
  options: [
    { text: word, isCorrect: true, imageId: null },
    { text: `не ${word}`, isCorrect: false, imageId: null },
  ],
})

const layout = generateWordSearchLayout(WORDS.map(({ word }) => word), { allowDiagonals: false }, 1)
if (!layout.ok) throw new Error('Test word search layout failed')
const otherLayout = generateWordSearchLayout(WORDS.map(({ word }) => word), { allowDiagonals: false }, 2)
if (!otherLayout.ok) throw new Error('Test word search layout failed')
const wordSearchContent = ({ width, height, allowDiagonals, grid, words }: typeof layout & { ok: true }) => ({
  width, height, allowDiagonals, grid, words,
})

const CROSSWORD_WORDS = [
  { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
  { word: 'Ток', clue: 'Электричество', row: 0, col: 2, direction: 'down' },
  { word: 'Сок', clue: 'Напиток', row: 2, col: 0, direction: 'across' },
]
const RANK_ITEMS = ['Меркурий', 'Венера', 'Земля', 'Марс'].map((text) => ({ text, imageId: null }))
const COMBO_BLOCKS = [
  ...WORDS.map((item) => ({ kind: 'quiz', question: quizQuestion(item) })),
  { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
  { kind: 'shortanswer', question: { text: 'Столица Франции?', imageId: null, answers: ['Париж'] } },
]

// content — исходное содержимое; edited — то же с изменённым ответом или, где ответа нет, с другой карточкой
const SAMPLES: Record<ActivityKind, { content: unknown; edited: unknown }> = {
  quiz: {
    content: WORDS.map(quizQuestion),
    edited: WORDS.map(quizQuestion).map((question, index) =>
      index === 0
        ? { ...question, options: question.options.map((option) => ({ ...option, isCorrect: !option.isCorrect })) }
        : question,
    ),
  },
  matching: {
    content: WORDS.map(({ word, hint }) => ({ term: word, definition: hint })),
    edited: WORDS.map(({ word, hint }, index) => ({ term: index === 0 ? 'кефир' : word, definition: hint })),
  },
  truefalse: {
    content: WORDS.map(({ hint }) => ({ statement: hint, answer: true })),
    edited: WORDS.map(({ hint }, index) => ({ statement: hint, answer: index !== 0 })),
  },
  fillblanks: {
    content: { segments: ['Кошка пьёт ', ', корова ест ', ', птица клюёт ', '.'], blanks: ['молоко', 'траву', 'зерно'] },
    edited: { segments: ['Кошка пьёт ', ', корова ест ', ', птица клюёт ', '.'], blanks: ['воду', 'траву', 'зерно'] },
  },
  groupsort: {
    content: [
      { name: 'Фрукты', items: ['яблоко', 'груша', 'слива', 'вишня'] },
      { name: 'Овощи', items: ['морковь', 'огурец', 'тыква', 'капуста'] },
    ],
    edited: [
      { name: 'Фрукты', items: ['яблоко', 'груша', 'слива', 'тыква'] },
      { name: 'Овощи', items: ['морковь', 'огурец', 'вишня', 'капуста'] },
    ],
  },
  anagram: { content: WORDS, edited: [{ word: 'кефир', hint: 'Белый напиток' }, ...WORDS.slice(1)] },
  flippairs: {
    content: WORDS.map(({ word }) => ({ text: word, imageId: null })),
    edited: WORDS.map(({ word }, index) => ({ text: index === 0 ? 'кефир' : word, imageId: null })),
  },
  puzzle: { content: { imageId: IMAGE_ID, size: 3 }, edited: { imageId: OTHER_IMAGE_ID, size: 3 } },
  crossword: {
    content: { width: 3, height: 3, words: CROSSWORD_WORDS },
    edited: {
      width: 3,
      height: 3,
      words: CROSSWORD_WORDS.map((item) => (item.word === 'Сок' ? { ...item, word: 'Бок' } : item)),
    },
  },
  wordsearch: { content: wordSearchContent(layout), edited: wordSearchContent(otherLayout) },
  rankorder: {
    content: { prompt: 'Планеты от Солнца', startLabel: 'Ближе', endLabel: 'Дальше', items: RANK_ITEMS },
    edited: { prompt: 'Планеты от Солнца', startLabel: 'Ближе', endLabel: 'Дальше', items: [...RANK_ITEMS].reverse() },
  },
  shortanswer: {
    content: WORDS.map(({ word, hint }) => ({ text: hint, imageId: null, answers: [word] })),
    edited: WORDS.map(({ word, hint }, index) => ({ text: hint, imageId: null, answers: [index === 0 ? 'кефир' : word] })),
  },
  missingletters: {
    content: { format: 'words', answerMode: 'choices', items: WORDS.map(gapped) },
    edited: {
      format: 'words',
      answerMode: 'choices',
      items: WORDS.map(gapped).map((item) => ({ ...item, gaps: item.gaps.map((gap) => ({ ...gap, start: 2, end: 3 })) })),
    },
  },
  combo: {
    content: COMBO_BLOCKS,
    edited: COMBO_BLOCKS.map((block) =>
      block.kind === 'truefalse' ? { kind: 'truefalse', item: { statement: 'Земля круглая', answer: false } } : block,
    ),
  },
}
const KINDS = Object.keys(SAMPLES) as ActivityKind[]
const UNGRADED: readonly ActivityKind[] = ['flippairs', 'puzzle']
const NOT_SWITCHABLE: readonly ActivityKind[] = ['truefalse', 'puzzle']

function rowOf(type: ActivityKind, overrides: Partial<RawActivityRow> = {}): RawActivityRow {
  const isUngraded = UNGRADED.includes(type)
  return {
    id: ACTIVITY_ID,
    teacherId: OWNER_ID,
    type,
    title: 'Слова',
    showAnswers: !isUngraded,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    groupSlug: 'other',
    timerMode: 'none',
    timeLimitSeconds: null,
    introTheme: 'nataskium-night',
    questions: SAMPLES[type].content,
    folderId: null,
    updatedAt: SAVED_AT,
    ...overrides,
  }
}

// Такой же объект, но ключи на всех уровнях идут в обратном порядке
function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).reverse().map(([key, inner]) => [key, reverseKeys(inner)]))
}

const harmlessEdit = (row: RawActivityRow): RawActivityRow => ({
  ...row,
  title: 'Слова без опечатки',
  groupSlug: 'languages',
  introTheme: 'nataskium-day',
  questions: reverseKeys(row.questions),
  updatedAt: RESAVED_AT,
})

// Одно задание, которое «учитель» пересохраняет между запросами учащегося
function makeGame(initial: RawActivityRow, secret = SECRET) {
  let row = initial
  let cache = createSwitchCache()
  const build = () =>
    makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => row },
      allowSwitch: false,
      cache,
      gameVersion: makeGameVersion(secret),
    })
  let resolver = build()
  return {
    get resolver() {
      return resolver
    },
    save(next: RawActivityRow) {
      row = next
    },
    restart() {
      cache = createSwitchCache()
      resolver = build()
    },
    async open(template?: ActivityKind) {
      const resolved = await resolver.resolveForGet(SHARE_TOKEN, { ...OWNER, template })
      if (resolved === null) throw new Error('Activity not found')
      return resolved
    },
    async version(template?: ActivityKind) {
      return versionOf(await makeGetPlayActivity({ resolver, imageUrl: (id) => `https://img.test/${id}`, shuffle: (items) => [...items] })(
        SHARE_TOKEN,
        { ...OWNER, template },
      ))
    },
  }
}

function versionOf(response: Awaited<ReturnType<ReturnType<typeof makeGetPlayActivity>>>): string {
  if (response.type === 'quiz') return response.quiz.version
  if (response.type === 'matching') return response.matching.version
  if (response.type === 'truefalse') return response.trueFalse.version
  return response.version
}

type Entry = Awaited<ReturnType<ReturnType<typeof makeGame>['open']>>['entry']

const segmentOf = (entry: Parameters<typeof wordSearchEndCell>[0]) => {
  const end = wordSearchEndCell(entry)
  return { startRow: entry.row, startCol: entry.col, endRow: end.row, endCol: end.col }
}

// Полностью верные ответы на ту игру, которую учащийся открыл; проверяются текущим состоянием сервера
async function finishWithRightAnswers(resolver: PlayActivityResolver, entry: Entry, version: string, template?: ActivityKind) {
  const { sources } = resolver
  const context = { ...OWNER, template }
  switch (entry.type) {
    case 'quiz': {
      const answers = entry.activity.questions.map(({ options }) => options.flatMap((option, i) => (option.isCorrect ? [i] : [])))
      return makeFinishQuiz({ quizzes: sources.quizzes })(SHARE_TOKEN, { version, answers }, context)
    }
    case 'matching':
      return makeFinishMatching({ matchings: sources.matchings })(SHARE_TOKEN, { version, answers: entry.activity.pairs.map(({ term }) => term) }, context)
    case 'truefalse':
      return makeFinishTrueFalse({ trueFalses: sources.trueFalses })(SHARE_TOKEN, { version, answers: entry.activity.items.map(({ answer }) => answer) }, context)
    case 'fillblanks':
      return makeFinishFillBlanks({ fillBlanks: sources.fillBlanks })(SHARE_TOKEN, { version, answers: [...entry.activity.blanks] }, context)
    case 'groupsort': {
      const answers = entry.activity.groups.flatMap(({ items }, groupIndex) => items.map((item) => ({ item, groupIndex })))
      return makeFinishGroupSort({ groupSort: sources.groupSort })(SHARE_TOKEN, { version, answers }, context)
    }
    case 'anagram':
      return makeFinishAnagram({ anagram: sources.anagram })(SHARE_TOKEN, { version, answers: entry.activity.items.map(({ word }) => word) }, context)
    case 'crossword':
      return makeFinishCrossword({ crossword: sources.crossword })(SHARE_TOKEN, { version, answers: entry.activity.content.words.map(({ word }) => word) }, context)
    case 'wordsearch':
      return makeFinishWordSearch({ wordSearch: sources.wordSearch })(SHARE_TOKEN, { version, found: entry.activity.content.words.map(segmentOf) }, context)
    case 'rankorder':
      return makeFinishRankOrder({ rankOrder: sources.rankOrder })(SHARE_TOKEN, { version, order: entry.activity.items.map(({ text }) => text) }, context)
    case 'shortanswer':
      return makeFinishShortAnswer({ shortAnswer: sources.shortAnswer })(SHARE_TOKEN, { version, answers: entry.activity.questions.map(({ answers }) => answers[0]!) }, context)
    case 'missingletters':
      return makeFinishMissingLetters({ missingLetters: sources.missingLetters })(SHARE_TOKEN, { version, answers: extractAllMissingLettersAnswers(entry.activity.content) }, context)
    case 'combo': {
      const answers = entry.activity.blocks.map((block) => {
        if (block.kind === 'quiz') return { kind: block.kind, selected: block.question.options.flatMap((option, i) => (option.isCorrect ? [i] : [])) }
        if (block.kind === 'truefalse') return { kind: block.kind, answer: block.item.answer }
        if (block.kind === 'shortanswer') return { kind: block.kind, answer: block.question.answers[0]! }
        throw new Error(`Unexpected block ${block.kind}`)
      })
      return makeFinishCombo({ combo: sources.combo })(SHARE_TOKEN, { version, answers }, context)
    }
    default:
      throw new Error(`${entry.type} is not graded`)
  }
}

// Проверка одного — последнего — элемента по ходу игры; null у типов без такого маршрута
async function checkLast(resolver: PlayActivityResolver, entry: Entry, version: string): Promise<unknown> {
  const { sources } = resolver
  switch (entry.type) {
    case 'quiz': {
      const index = entry.activity.questions.length - 1
      const right = entry.activity.questions[index]!.options.flatMap((option, i) => (option.isCorrect ? [i] : []))
      const { correct } = await makeCheckAnswer({ quizzes: sources.quizzes })(SHARE_TOKEN, { version, questionIndex: index, selected: right })
      return canonicalStringify(correct) === canonicalStringify(right)
    }
    case 'truefalse': {
      const index = entry.activity.items.length - 1
      return (await makeCheckTrueFalse({ trueFalses: sources.trueFalses })(SHARE_TOKEN, { version, index, answer: entry.activity.items[index]!.answer })).correct
    }
    case 'anagram': {
      const index = entry.activity.items.length - 1
      return (await makeCheckAnagram({ anagram: sources.anagram })(SHARE_TOKEN, { version, index, answer: entry.activity.items[index]!.word })).correct
    }
    case 'crossword': {
      const wordIndex = entry.activity.content.words.length - 1
      return (await makeCheckCrossword({ crossword: sources.crossword })(SHARE_TOKEN, { version, wordIndex, answer: entry.activity.content.words[wordIndex]!.word })).correct
    }
    case 'wordsearch': {
      const wordIndex = entry.activity.content.words.length - 1
      const response = await makeCheckWordSearch({ wordSearch: sources.wordSearch })(SHARE_TOKEN, { version, ...segmentOf(entry.activity.content.words[wordIndex]!) })
      return response.matched && response.wordIndex === wordIndex
    }
    case 'rankorder':
      return (await makeCheckRankOrder({ rankOrder: sources.rankOrder })(SHARE_TOKEN, { version, order: entry.activity.items.map(({ text }) => text) })).allCorrect
    case 'shortanswer': {
      const questionIndex = entry.activity.questions.length - 1
      return (await makeCheckShortAnswer({ shortAnswer: sources.shortAnswer })(SHARE_TOKEN, { version, questionIndex, answer: entry.activity.questions[questionIndex]!.answers[0]! })).correct
    }
    case 'missingletters': {
      if (entry.activity.content.format !== 'words') return null
      const itemIndex = entry.activity.content.items.length - 1
      const item = entry.activity.content.items[itemIndex]!
      const { results } = await makeCheckMissingLetters({ missingLetters: sources.missingLetters })(SHARE_TOKEN, { version, itemIndex, answers: extractGapAnswers(item.word, item.gaps) })
      return results.every(Boolean)
    }
    case 'combo': {
      const response = await makeCheckCombo({ combo: sources.combo })(SHARE_TOKEN, { version, blockIndex: entry.activity.blocks.length - 1, answer: { kind: 'shortanswer', answer: 'Париж' } })
      return response.kind === 'shortanswer' && response.correct
    }
    default:
      return null
  }
}

// Всё, что учащийся видит и на что отвечает: без названия, темы и времени сохранения
function playedContent(entry: Entry): unknown {
  return { ...entry.activity, title: undefined, introTheme: undefined, updatedAt: undefined }
}

describe('версия игры: безвредное сохранение не сбрасывает игру', () => {
  it.each(KINDS)('%s: название, тема, раздел, порядок ключей и время сохранения версию не меняют', async (kind) => {
    const game = makeGame(rowOf(kind))
    const before = await game.version()
    game.save(harmlessEdit(rowOf(kind)))
    expect(await game.version()).toBe(before)
  })

  it.each(KINDS.filter((kind) => !UNGRADED.includes(kind)))('%s: начатая игра проверяется и завершается на 100 %%', async (kind) => {
    const game = makeGame(rowOf(kind))
    const { entry } = await game.open()
    const version = await game.version()
    game.save(harmlessEdit(rowOf(kind)))

    expect([true, null]).toContain(await checkLast(game.resolver, entry, version))
    expect((await finishWithRightAnswers(game.resolver, entry, version)).result.percent).toBe(100)
  })
})

describe('версия игры: правка, важная для игры, её меняет', () => {
  it.each(KINDS)('%s: изменённый ответ или содержимое', async (kind) => {
    const game = makeGame(rowOf(kind))
    const before = await game.version()
    game.save(rowOf(kind, { questions: SAMPLES[kind].edited }))
    expect(await game.version()).not.toBe(before)
  })

  it.each(KINDS.filter((kind) => !UNGRADED.includes(kind)))('%s: после правки ответа начатая игра получает 409', async (kind) => {
    const game = makeGame(rowOf(kind))
    const { entry } = await game.open()
    const version = await game.version()
    game.save(rowOf(kind, { questions: SAMPLES[kind].edited }))
    await expect(finishWithRightAnswers(game.resolver, entry, version)).rejects.toMatchObject({ status: 409 })
  })

  it.each<[string, Partial<RawActivityRow>]>([
    ['порядок вопросов', { questions: [...WORDS.map(quizQuestion)].reverse() }],
    ['картинка', { questions: WORDS.map(quizQuestion).map((question) => ({ ...question, imageId: IMAGE_ID })) }],
    ['текст вопроса', { questions: WORDS.map(quizQuestion).map((question) => ({ ...question, text: `${question.text}?` })) }],
    ['показ ответов', { showAnswers: false }],
    ['случайный порядок', { shuffleQuestions: true }],
    ['включение оценки', { gradingScale: 'five' }],
    ['таймер', { timerMode: 'limit', timeLimitSeconds: 300 }],
  ])('настройка или содержимое: %s', async (_name, change) => {
    const game = makeGame(rowOf('quiz'))
    const before = await game.version()
    game.save(rowOf('quiz', change))
    expect(await game.version()).not.toBe(before)
  })

  it('другая шкала', async () => {
    const game = makeGame(rowOf('quiz', { gradingScale: 'five' }))
    const before = await game.version()
    game.save(rowOf('quiz', { gradingScale: 'ten' }))
    expect(await game.version()).not.toBe(before)
  })

  it('пороги своей шкалы — меняют, порядок ключей в них — нет', async () => {
    const scale = (minPercent: number) => [{ minPercent, label: 'Отлично' }, { minPercent: 0, label: 'Ещё раз' }]
    const custom = (minPercent: number) => rowOf('quiz', { gradingScale: 'custom', customGradingScale: scale(minPercent) })
    const game = makeGame(custom(80))
    const before = await game.version()
    game.save({ ...custom(80), customGradingScale: reverseKeys(scale(80)) })
    expect(await game.version()).toBe(before)
    game.save(custom(70))
    expect(await game.version()).not.toBe(before)
  })
})

describe('версия игры не помогает угадать скрытые ответы', () => {
  it.each(KINDS)('%s: зависит от секрета и от задания, помещается в схему', async (kind) => {
    const version = await makeGame(rowOf(kind)).version()
    expect(version).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(await makeGame(rowOf(kind), 'another-fake-secret-0123456789abcdef').version()).not.toBe(version)
    // Копия того же содержимого: иначе догадки проверялись бы на собственном задании
    expect(await makeGame(rowOf(kind, { id: OTHER_ACTIVITY_ID })).version()).not.toBe(version)
  })

  it.each(KINDS)('%s: не равна обычному хэшу тех же данных', (kind) => {
    const activity = parseStoredActivityRow(rowOf(kind))
    const version = makeGameVersion(SECRET)(ACTIVITY_ID, activity)
    const fingerprint = gameFingerprint(ACTIVITY_ID, activity)
    for (const payload of [fingerprint, `play-version:v1:${fingerprint}`]) {
      expect(createHash('sha256').update(payload).digest('base64url')).not.toBe(version)
    }
  })
})

describe('смена шаблона и правка во время игры', () => {
  it.each(KINDS)('%s: после безвредной правки каждый шаблон проверяется в том же порядке — с кэшем и без него', async (kind) => {
    const game = makeGame(rowOf(kind))
    const templates = (await game.open()).compatibleTemplates!.filter((template) => template !== kind)
    if (!NOT_SWITCHABLE.includes(kind)) expect(templates.length).toBeGreaterThan(0)

    for (const template of templates) {
      game.save(rowOf(kind))
      const { entry } = await game.open(template)
      const version = await game.version(template)
      game.save(harmlessEdit(rowOf(kind)))

      for (const mode of ['кэш', 'перезапуск']) {
        if (mode === 'перезапуск') game.restart()
        const after = await game.open(template)
        expect(playedContent(after.entry), `${template}, ${mode}`).toEqual(playedContent(entry))
        expect(after.entry.activity.title).toBe('Слова без опечатки')
        expect(after.entry.activity.introTheme).toBe('nataskium-day')
        expect(await game.version(template)).toBe(version)
        if (UNGRADED.includes(template)) continue
        expect((await finishWithRightAnswers(game.resolver, entry, version, template)).result.percent, `${template}, ${mode}`).toBe(100)
      }
    }
  })

  it('правка ответа видна в другом шаблоне сразу, а начатая игра получает 409', async () => {
    const game = makeGame(rowOf('anagram'))
    const { entry } = await game.open('shortanswer')
    const version = await game.version('shortanswer')
    game.save(rowOf('anagram', { questions: SAMPLES.anagram.edited, updatedAt: RESAVED_AT }))

    await expect(finishWithRightAnswers(game.resolver, entry, version, 'shortanswer')).rejects.toMatchObject({ status: 409 })
    const after = await game.open('shortanswer')
    if (after.entry.type !== 'shortanswer') throw new Error('Expected shortanswer')
    expect(after.entry.activity.questions.flatMap(({ answers }) => answers)).toContain('кефир')
  })

  it('сохранённая копия совпадает с игрой, которую учитель пробовал', async () => {
    const row = harmlessEdit(rowOf('anagram'))
    const { entry } = await makeGame(row).open('wordsearch')
    if (entry.type !== 'wordsearch') throw new Error('Expected wordsearch')
    const createWordSearch = vi.fn(async () => ({ id: 'copy' }))
    const convert = makeConvertQuiz({
      activities: { findOwnedAny: async () => row, countByTeacher: async () => 0, folderOwnedByTeacher: async () => true },
      imageCopier: null,
      createWordSearch,
    } as unknown as Parameters<typeof makeConvertQuiz>[0])

    await convert(OWNER_ID, ACTIVITY_ID, { targetType: 'wordsearch' })
    expect(createWordSearch.mock.calls[0]).toContainEqual(
      expect.objectContaining({ content: expect.objectContaining({ grid: entry.activity.content.grid }) }),
    )
  })
})

describe('подключение в приложении', () => {
  it('игра по ссылке и из библиотеки отдаёт одну версию, и она не время сохранения', async () => {
    const row = { ...rowOf('quiz'), shareToken: SHARE_TOKEN }
    const prisma = { quiz: { findFirst: async () => row } } as unknown as PrismaClient
    const app = createTestApp({ prisma })
    const versions: string[] = []
    for (const path of [`/api/play/${SHARE_TOKEN}`, '/api/library/play/1']) {
      const response = await app.request(path, {}, fromIp())
      expect(response.status).toBe(200)
      versions.push(((await response.json()) as { quiz: { version: string } }).quiz.version)
    }
    expect(versions[0]).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(versions[1]).toBe(versions[0])
  })
})
