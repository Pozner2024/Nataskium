import { generateCrosswordLayout } from '@nataskium/shared/crossword'
import {
  anagramInputSchema,
  comboInputSchema,
  crosswordInputSchema,
  fillBlanksInputSchema,
  flipPairsInputSchema,
  groupSortInputSchema,
  matchingInputSchema,
  missingLettersInputSchema,
  puzzleInputSchema,
  quizInputSchema,
  rankOrderInputSchema,
  shortAnswerInputSchema,
  trueFalseInputSchema,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import { generateWordSearchLayout } from '@nataskium/shared/word-search'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/features/auth'
import { useAnagramEditorStore } from '@/widgets/anagram-editor'
import { useComboEditorStore } from '@/widgets/combo-editor'
import { useCrosswordEditorStore } from '@/widgets/crossword-editor'
import { useFillBlanksEditorStore } from '@/widgets/fill-blanks-editor'
import { useFlipPairsEditorStore } from '@/widgets/flip-pairs-editor'
import { useGroupSortEditorStore } from '@/widgets/group-sort-editor'
import { useMatchingEditorStore } from '@/widgets/matching-editor'
import { useMissingLettersEditorStore } from '@/widgets/missing-letters-editor'
import { usePuzzleEditorStore } from '@/widgets/puzzle-editor'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import { useRankOrderEditorStore } from '@/widgets/rank-order-editor'
import { useShortAnswerEditorStore } from '@/widgets/short-answer-editor'
import { useTrueFalseEditorStore } from '@/widgets/true-false-editor'
import { useWordSearchEditorStore } from '@/widgets/word-search-editor'

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type Body = Record<string, Json>
type EditorStore = {
  id: string | null
  saveStatus: string
  isDirty: boolean
  load: (id: string) => Promise<void>
  save: () => Promise<boolean>
  reset: () => void
}

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const IMAGE_ID = '1b2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f'
const OTHER_IMAGE_ID = '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
const IMAGE_URL = 'https://storage.example.test/image.webp'
const WORDS = ['КОТ', 'ТОК', 'КИТ']

const UNGRADED = {
  title: 'Первое название',
  group: 'other',
  hiddenFromLibrary: true,
  timer: { mode: 'limit', seconds: 300 },
  introTheme: 'nataskium-night',
}
const GRADED = {
  ...UNGRADED,
  showAnswers: true,
  gradingScale: 'custom',
  customGradingScale: [{ minPercent: 60, label: 'Зачёт' }, { minPercent: 0, label: 'Ещё раз' }],
}

const QUESTION = {
  text: 'Столица Франции?',
  imageId: IMAGE_ID,
  options: [{ text: 'Париж', isCorrect: true, imageId: null }, { text: 'Рим', isCorrect: false, imageId: null }],
}
const GAP_WORD = { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] }
const RANK = { prompt: 'По порядку', startLabel: 'Раньше', endLabel: 'Позже', items: ['А', 'Б', 'В'].map((text) => ({ text, imageId: null })) }

function crosswordContent(words = WORDS, hint = 'Подсказка'): Json {
  const layout = generateCrosswordLayout(words.map((word) => ({ word, clue: `${hint} ${word}` })), 1)
  if (!layout.ok) throw new Error('Expected crossword layout')
  return { width: layout.width, height: layout.height, words: layout.words }
}

function wordSearchContent(words = WORDS, allowDiagonals = false, seed = 1): Json {
  const layout = generateWordSearchLayout(words, { allowDiagonals }, seed)
  if (!layout.ok) throw new Error('Expected word search layout')
  return { width: layout.width, height: layout.height, allowDiagonals: layout.allowDiagonals, grid: layout.grid, words: layout.words }
}

// wrapper — обёртка ответа сервера, draft — поле store с черновиком
// contents — другое содержимое там, где поля зависят друг от друга и по одному не меняются
type Editor = {
  useStore: () => unknown
  schema: { safeParse: (value: unknown) => { success: boolean } }
  wrapper?: string
  draft: string
  body: Body
  contents?: Body[]
}
const EDITORS: [string, Editor][] = [
  ['quizzes', { useStore: useQuizEditorStore, schema: quizInputSchema, wrapper: 'quiz', draft: 'quiz', body: { ...GRADED, shuffleQuestions: true, questions: [QUESTION] } }],
  ['matchings', { useStore: useMatchingEditorStore, schema: matchingInputSchema, wrapper: 'matching', draft: 'matching', body: { ...GRADED, pairs: [{ term: 'Митоз', definition: 'Деление' }, { term: 'Ядро', definition: 'Хранит ДНК' }] } }],
  ['true-false', { useStore: useTrueFalseEditorStore, schema: trueFalseInputSchema, wrapper: 'trueFalse', draft: 'trueFalse', body: { ...GRADED, shuffleQuestions: true, items: [{ statement: 'Земля круглая', answer: true }, { statement: 'Луна — звезда', answer: false }] } }],
  ['fill-blanks', { useStore: useFillBlanksEditorStore, schema: fillBlanksInputSchema, draft: 'fillBlanks', body: { ...GRADED, segments: ['Столица — ', ', река — ', '.'], blanks: ['Париж', 'Сена'] } }],
  ['group-sort', { useStore: useGroupSortEditorStore, schema: groupSortInputSchema, draft: 'activity', body: { ...GRADED, groups: [{ name: 'Фрукты', items: ['яблоко', 'груша'] }, { name: 'Овощи', items: ['лук', 'репа'] }] } }],
  ['anagram', { useStore: useAnagramEditorStore, schema: anagramInputSchema, draft: 'activity', body: { ...GRADED, shuffleQuestions: true, items: [{ word: 'кошка', hint: 'Мяукает' }, { word: 'собака', hint: 'Лает' }] } }],
  ['crossword', { useStore: useCrosswordEditorStore, schema: crosswordInputSchema, draft: 'activity', body: { ...GRADED, content: crosswordContent() }, contents: [
    { content: crosswordContent(WORDS, 'Другая подсказка') },
    { content: crosswordContent([...WORDS, 'ТИК']) },
  ] }],
  ['word-search', { useStore: useWordSearchEditorStore, schema: wordSearchInputSchema, draft: 'activity', body: { ...GRADED, content: wordSearchContent() }, contents: [
    { content: wordSearchContent(WORDS, false, 2) },
    { content: wordSearchContent(WORDS, true) },
    { content: wordSearchContent([...WORDS, 'ТИК']) },
  ] }],
  ['rank-order', { useStore: useRankOrderEditorStore, schema: rankOrderInputSchema, draft: 'activity', body: { ...GRADED, ...RANK } }],
  ['short-answer', { useStore: useShortAnswerEditorStore, schema: shortAnswerInputSchema, draft: 'activity', body: { ...GRADED, shuffleQuestions: true, questions: [{ text: 'Столица?', imageId: null, answers: ['Париж', 'Paris'] }] } }],
  ['missing-letters', { useStore: useMissingLettersEditorStore, schema: missingLettersInputSchema, draft: 'activity', body: { ...GRADED, shuffleQuestions: true, content: { format: 'words', answerMode: 'choices', items: [GAP_WORD, { ...GAP_WORD, word: 'корова' }] } }, contents: [
    {
      shuffleQuestions: false,
      content: {
        format: 'text',
        answerMode: 'keyboard',
        text: 'На опушке росла берёза.',
        gaps: [{ start: 3, end: 4, distractors: [] }, { start: 17, end: 18, distractors: [] }],
      },
    },
  ] }],
  ['flip-pairs', { useStore: useFlipPairsEditorStore, schema: flipPairsInputSchema, draft: 'activity', body: { ...UNGRADED, showAnswers: false, gradingScale: null, cards: [{ text: 'Кот', imageId: IMAGE_ID }, { text: 'Пёс', imageId: null }] } }],
  ['puzzles', { useStore: usePuzzleEditorStore, schema: puzzleInputSchema, draft: 'activity', body: { ...UNGRADED, showAnswers: false, gradingScale: null, content: { imageId: IMAGE_ID, size: 3 } } }],
  ['combo', { useStore: useComboEditorStore, schema: comboInputSchema, draft: 'activity', body: {
    ...GRADED,
    shuffleQuestions: true,
    blocks: [
      { kind: 'quiz', question: QUESTION },
      { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
      { kind: 'shortanswer', question: { text: 'Столица?', imageId: null, answers: ['Париж'] } },
      { kind: 'anagram', item: { word: 'кошка', hint: 'Мяукает' } },
      { kind: 'missingletters', answerMode: 'choices', item: GAP_WORD },
      { kind: 'rankorder', content: RANK },
    ],
  } }],
]

// jsonb в Postgres не хранит порядок ключей; адреса картинок добавляет сервер
function asServerJson(value: Json, withImageUrls: boolean): Json {
  if (Array.isArray(value)) return value.map((item) => asServerJson(item, withImageUrls))
  if (value === null || typeof value !== 'object') return value
  const entries = Object.entries(value).reverse().map(([key, item]): [string, Json] => [key, asServerJson(item, withImageUrls)])
  if (withImageUrls && 'imageId' in value) entries.push(['imageUrl', value.imageId === null ? null : IMAGE_URL])
  return Object.fromEntries(entries)
}

function createServer(path: string, wrapper: string | undefined, initial: Body) {
  const server = {
    stored: structuredClone(initial),
    version: 1,
    patches: [] as Body[],
    reads: 0,
    loseNextResponse: false,
    isOffline: false,
    isReadBroken: false,
    change(next: Body) {
      server.stored = next
      server.version += 1
    },
  }
  const updatedAt = () => `2027-01-02T10:00:00.${String(server.version).padStart(3, '0')}Z`

  function respond(): Response {
    const activity = {
      ...(asServerJson(server.stored, path !== 'puzzles') as Body),
      id: ID,
      shareToken: 'abcdefghijklmnopqrstuv',
      joinCode: '1234',
      createdAt: '2027-01-02T09:00:00.000Z',
      updatedAt: updatedAt(),
      ...(path === 'puzzles' ? { imageUrl: IMAGE_URL } : {}),
    }
    return Response.json(wrapper === undefined ? activity : { [wrapper]: activity })
  }

  vi.stubGlobal('fetch', async (url: string, options: RequestInit = {}) => {
    if (!String(url).startsWith(`/api/${path}/`)) return Response.json({ error: 'Not found' }, { status: 404 })
    if (server.isOffline) throw new TypeError('Failed to fetch')
    if (options.method === 'GET') {
      server.reads += 1
      return server.isReadBroken ? Response.json({ error: 'Internal error' }, { status: 500 }) : respond()
    }
    const body = JSON.parse(String(options.body)) as Body
    server.patches.push(body)
    const ifMatch = (options.headers as Record<string, string>)['If-Match']
    if (ifMatch !== `"${ID}:${updatedAt()}"`) return Response.json({ error: 'Activity was updated' }, { status: 412 })
    server.change(body)
    if (server.loseNextResponse) {
      server.loseNextResponse = false
      throw new TypeError('Failed to fetch')
    }
    return respond()
  })
  return server
}

function signIn(teacherId: string): void {
  useAuthStore().setSession({
    accessToken: `access-${teacherId}`,
    teacher: { id: teacherId, email: `${teacherId}@example.test`, displayName: 'А', hasPassword: true, hasGoogle: false },
  })
}

beforeEach(() => {
  setActivePinia(createPinia())
  signIn('t1')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openEditor([path, { useStore, wrapper, draft, body }]: (typeof EDITORS)[number]) {
  const server = createServer(path, wrapper, body)
  const store = useStore() as EditorStore
  await store.load(ID)
  const setTitle = (title: string): void => {
    ;(store as unknown as Record<string, { title: string }>)[draft]!.title = title
  }
  const getTitle = (): string => (store as unknown as Record<string, { title: string }>)[draft]!.title
  return { server, store, setTitle, getTitle }
}

async function openWithLostSave(editor: (typeof EDITORS)[number]) {
  const opened = await openEditor(editor)
  opened.setTitle('Второе название')
  opened.server.loseNextResponse = true
  expect(await opened.store.save()).toBe(false)
  expect(opened.store.saveStatus).toBe('failed')
  expect(opened.server.stored.title).toBe('Второе название')
  return opened
}

const OTHER_VALUES: Record<string, Json[]> = {
  group: ['english'],
  introTheme: ['nataskium-day'],
  timer: [{ mode: 'none' }, { mode: 'stopwatch' }, { mode: 'limit', seconds: 600 }],
  customGradingScale: [
    [{ minPercent: 70, label: 'Зачёт' }, { minPercent: 0, label: 'Ещё раз' }],
    [{ minPercent: 60, label: 'Сдал' }, { minPercent: 0, label: 'Ещё раз' }],
    [{ minPercent: 60, label: 'Зачёт' }, { minPercent: 30, label: 'Почти' }, { minPercent: 0, label: 'Ещё раз' }],
  ],
  imageId: [OTHER_IMAGE_ID],
  size: [4],
  gaps: [[{ start: 2, end: 3, distractors: ['а', 'у'] }], [{ start: 1, end: 2, distractors: ['а'] }]],
  // Меняются не по одному: шкала — со своими строками, верный вариант — с неверным, режим ответа — с вариантами букв
  gradingScale: [],
  isCorrect: [],
  answerMode: [],
  kind: [],
  format: [],
}

function isOption(value: Json): value is Body {
  return value !== null && typeof value === 'object' && 'isCorrect' in value
}

function withoutDistractors(item: Body): Body {
  return { ...item, gaps: (item.gaps as Body[]).map((gap) => ({ ...gap, distractors: [] })) }
}

// По одной допустимой чужой правке на каждое значение
function otherValues(value: Json, key = ''): Json[] {
  if (OTHER_VALUES[key] !== undefined) return OTHER_VALUES[key]
  if (typeof value === 'string') return [`${value}я`]
  if (typeof value === 'boolean') return [!value]
  if (Array.isArray(value)) {
    const changed = value.flatMap((item, index) => otherValues(item).map((next) => value.with(index, next)))
    const swapped = value.map((item) => (isOption(item) ? { ...item, isCorrect: !item.isCorrect } : item))
    return [value.toReversed(), swapped, ...changed].filter((next) => JSON.stringify(next) !== JSON.stringify(value))
  }
  if (value === null || typeof value !== 'object') return []
  const changed: Json[] = Object.entries(value).flatMap(([name, item]) =>
    otherValues(item, name).map((next) => ({ ...value, [name]: next })),
  )
  if (value.answerMode === 'choices') {
    changed.push({
      ...value,
      answerMode: 'keyboard',
      ...(value.item ? { item: withoutDistractors(value.item as Body) } : {}),
      ...(value.items ? { items: (value.items as Body[]).map(withoutDistractors) } : {}),
    })
  }
  return changed
}

function foreignBodies({ body, contents = [] }: Editor): Body[] {
  const { content, showAnswers, ...rest } = body
  const changeable = body.gradingScale === null ? rest : { ...rest, showAnswers: showAnswers! }
  const isContentReplaced = contents.length > 0 && !(content as Body).items
  return [
    ...(otherValues(isContentReplaced || content === undefined ? changeable : { ...changeable, content }) as Body[]).map((next) => ({ ...body, ...next })),
    ...contents.map((next) => ({ ...body, ...next })),
    ...(body.gradingScale === null ? [] : [{ ...body, gradingScale: 'five', customGradingScale: null }]),
  ]
}

describe.each(EDITORS)('%s: ответ на сохранение потерялся', (...editor) => {
  it('повторное сохранение проходит и сохраняет дописанное', async () => {
    const { server, store, setTitle, getTitle } = await openWithLostSave(editor)
    setTitle('Третье название')

    expect(await store.save()).toBe(true)

    expect(store.saveStatus).toBe('saved')
    expect(store.isDirty).toBe(false)
    expect(getTitle()).toBe('Третье название')
    expect(server.stored.title).toBe('Третье название')
    expect(server.patches).toHaveLength(3)

    setTitle('Четвёртое название')
    expect(await store.save()).toBe(true)
    expect(server.patches).toHaveLength(4)
  })

  it('чужая правка любого поля остаётся конфликтом и не затирается', async () => {
    const { server, store, setTitle } = await openEditor(editor)
    const sent: Body = { ...editor[1].body, title: 'Второе название' }
    const changes = foreignBodies({ ...editor[1], body: sent })
    // У игр без оценки эти поля всегда одинаковые
    const fixed = sent.gradingScale === null ? ['showAnswers', 'gradingScale'] : []
    const changedKeys = new Set(changes.flatMap((next) => Object.keys(next).filter((key) => next[key] !== sent[key])))
    expect([...changedKeys, ...fixed].sort()).toEqual(Object.keys(sent).sort())

    for (const foreign of changes) {
      const name = JSON.stringify(foreign)
      expect(editor[1].schema.safeParse(foreign).success, name).toBe(true)
      server.change(structuredClone(editor[1].body))
      store.reset()
      await store.load(ID)
      setTitle('Второе название')
      server.loseNextResponse = true
      await store.save()
      server.change(foreign)
      server.reads = 0

      expect(await store.save(), name).toBe(false)
      expect(store.saveStatus).toBe('conflict')
      expect(server.reads).toBe(1)
      expect(server.stored).toBe(foreign)

      // Память стирает только состоявшееся сравнение: после неудачного чтения задание читалось бы снова
      expect(await store.save(), name).toBe(false)
      expect(server.reads, name).toBe(1)
    }
  })

  it('без потерянного сохранения 412 — сразу конфликт, задание не перечитывается', async () => {
    const { server, store, setTitle } = await openEditor(editor)
    server.change({ ...server.stored })
    setTitle('Второе название')

    expect(await store.save()).toBe(false)

    expect(store.saveStatus).toBe('conflict')
    expect(server.reads).toBe(1)
    expect(server.patches).toHaveLength(1)
  })

  it('после ухода из редактора потерянное сохранение забыто', async () => {
    const { server, store, setTitle } = await openWithLostSave(editor)
    store.reset()
    await store.load(ID)
    server.change({ ...server.stored })
    setTitle('Третье название')

    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('conflict')
  })
})

describe('потерянное сохранение: границы', () => {
  const QUIZ = EDITORS[0]!

  it('задание не прочиталось — конфликт, как раньше; следующая попытка удаётся', async () => {
    const { server, store, setTitle } = await openWithLostSave(QUIZ)
    setTitle('Третье название')
    server.isReadBroken = true
    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('conflict')
    expect(server.stored.title).toBe('Второе название')

    server.isReadBroken = false
    expect(await store.save()).toBe(true)
    expect(server.stored.title).toBe('Третье название')
  })

  it('несколько нажатий без связи не мешают узнать своё сохранение', async () => {
    const { server, store, setTitle } = await openWithLostSave(QUIZ)
    server.isOffline = true
    setTitle('Третье название')
    expect(await store.save()).toBe(false)
    server.isOffline = false
    setTitle('Четвёртое название')

    expect(await store.save()).toBe(true)
    expect(server.stored.title).toBe('Четвёртое название')
  })

  it('смена учителя забывает потерянное сохранение', async () => {
    const { server, store, setTitle } = await openWithLostSave(QUIZ)
    signIn('t2')
    expect(store.id).toBeNull()
    await store.load(ID)
    server.change({ ...server.stored })
    setTitle('Третье название')

    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('conflict')
  })
})
