import { randomUUID } from 'node:crypto'
import { ACTIVITY_KINDS, type ActivityKind, libraryListResponseSchema, quizResponseSchema } from '@nataskium/shared/schemas'
import { generateWordSearchLayout } from '@nataskium/shared/word-search'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import { quizImageKey } from '../../src/features/quiz-images'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { makeMemoryImageStorage } from '../fakes/memoryImageStorage'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const question = { text: 'Столица Франции?', options: [{ text: 'Париж', isCorrect: true }, { text: 'Рим', isCorrect: false }] }
const wordSearch = generateWordSearchLayout(['Кот', 'Лес', 'Дом'], { allowDiagonals: false }, 1)
if (!wordSearch.ok) throw new Error('Не удалось создать сетку для теста')
const { width, height, grid, words, allowDiagonals } = wordSearch
const puzzleImage = randomUUID()
const facts = [{ statement: 'Земля круглая', answer: true }, { statement: 'Солнце холодное', answer: false }]
const examples: Record<ActivityKind, [string, object]> = {
  quiz: ['quizzes', { questions: [question] }],
  matching: ['matchings', { pairs: [{ term: 'кот', definition: 'мяукает' }, { term: 'пёс', definition: 'лает' }] }],
  truefalse: ['true-false', { items: facts }],
  fillblanks: ['fill-blanks', { segments: ['Столица — ', ', река — ', '.'], blanks: ['Париж', 'Сена'] }],
  groupsort: ['group-sort', { groups: [{ name: 'Фрукты', items: ['Яблоко', 'Груша'] }, { name: 'Овощи', items: ['Морковь', 'Огурец'] }] }],
  anagram: ['anagram', { items: [{ word: 'Париж', hint: 'Столица' }, { word: 'Сена', hint: 'Река' }] }],
  flippairs: ['flip-pairs', { cards: [{ text: 'Кот', imageId: null }, { text: 'Пёс', imageId: null }] }],
  crossword: ['crossword', { content: { width: 3, height: 3, words: [
    { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
    { word: 'Ток', clue: 'Электричество', row: 0, col: 2, direction: 'down' },
    { word: 'Сок', clue: 'Напиток', row: 2, col: 0, direction: 'across' },
  ] } }],
  wordsearch: ['word-search', { content: { width, height, grid, words, allowDiagonals } }],
  rankorder: ['rank-order', {
    prompt: 'От Солнца', startLabel: 'Ближе', endLabel: 'Дальше',
    items: ['Меркурий', 'Венера', 'Земля'].map(text => ({ text, imageId: null })),
  }],
  shortanswer: ['short-answer', { questions: [{ text: 'Столица Франции?', imageId: null, answers: ['Париж'] }] }],
  missingletters: ['missing-letters', { content: {
    format: 'words', answerMode: 'choices', items: [
      { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
      { word: 'корова', hint: 'Животное', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
    ],
  } }],
  puzzle: ['puzzles', { content: { imageId: puzzleImage, size: 3 } }],
  combo: ['combo', { blocks: facts.map(item => ({ kind: 'truefalse', item })) }],
}
const base = { title: 'Проверка', showAnswers: false, gradingScale: null }
const quiz = { ...base, questions: [question] }
let prisma: PrismaClient

beforeAll(async () => { prisma = await createTestPrisma() })
beforeEach(async () => { await truncateAll(prisma) })
afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

function setup() {
  const { storage } = makeMemoryImageStorage()
  const app = createTestApp({ prisma, imageStorage: storage })
  async function request(method: string, path: string, teacherId?: string, body?: unknown, etag?: string) {
    const headers = new Headers({ origin: TEST_WEB_ORIGIN })
    if (teacherId) headers.set('authorization', `Bearer ${await tokens.signAccessToken(teacherId)}`)
    if (etag) headers.set('if-match', etag)
    if (body !== undefined) headers.set('content-type', 'application/json')
    return app.request(path, { method, headers, body: JSON.stringify(body) }, fromIp())
  }
  return { request, storage }
}

describe('Видимость задания в библиотеке', () => {
  it.each(ACTIVITY_KINDS)('%s — создание скрытым, чтение, повторная публикация и скрытие', async (kind) => {
    const { request, storage } = setup()
    const { id } = await createTeacher(prisma)
    if (kind === 'puzzle') {
      await prisma.quizImage.create({ data: { id: puzzleImage, teacherId: id } })
      await storage.put(quizImageKey(puzzleImage), new Uint8Array([1]), 'image/webp')
    }
    const [route, content] = examples[kind]
    const input = { ...base, ...content, hiddenFromLibrary: true }
    const created = await request('POST', `/api/${route}`, id, input)
    expect(created.status).toBe(201)
    const row = await prisma.quiz.findFirstOrThrow({ where: { teacherId: id } })
    expect(row.isPublic).toBe(false)
    const path = `/api/${route}/${row.id}`
    const flag = { hiddenFromLibrary: true }
    const nested = { quiz: 'quiz', matching: 'matching', truefalse: 'trueFalse' } as Partial<Record<ActivityKind, string>>
    const key = nested[kind]
    const expected = key ? { [key]: flag } : flag
    expect(await created.json()).toMatchObject(expected)
    const loaded = await request('GET', path, id)
    expect(await loaded.json()).toMatchObject(expected)
    const published = await request('PATCH', path, id, { ...input, hiddenFromLibrary: false }, activityEtag(loaded))
    expect(published.status).toBe(200)
    expect((await prisma.quiz.findUniqueOrThrow({ where: { id: row.id } })).isPublic).toBe(true)
    const hidden = await request('PATCH', path, id, input, activityEtag(published))
    expect(hidden.status).toBe(200)
    expect(await hidden.json()).toMatchObject(expected)
    expect((await prisma.quiz.findUniqueOrThrow({ where: { id: row.id } })).isPublic).toBe(false)
  })

  it('скрывает из поиска, игры и копирования, сохраняя ссылку, код и «Мои задания»', async () => {
    const { request } = setup()
    const owner = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const created = await request('POST', '/api/quizzes', owner.id, quiz)
    const { quiz: { id, shareToken, joinCode } } = quizResponseSchema.parse(await created.json())
    const { publicNumber } = await prisma.quiz.findUniqueOrThrow({ where: { id } })
    const library = `/api/library/play/${publicNumber}`
    const search = '/api/library?group=other&q=' + encodeURIComponent(base.title)
    const path = `/api/quizzes/${id}`
    const hidden = { ...quiz, hiddenFromLibrary: true }
    const revision = activityEtag(created)
    expect((await request('GET', library)).status).toBe(200)
    expect(libraryListResponseSchema.parse(await (await request('GET', search)).json()).quizzes).toHaveLength(1)
    expect((await request('PATCH', path, other.id, hidden, revision)).status).toBe(404)
    expect((await request('PATCH', path, owner.id, { ...quiz, hiddenFromLibrary: 'false' }, revision)).status).toBe(400)
    const saved = await request('PATCH', path, owner.id, hidden, revision)
    expect(saved.status).toBe(200)
    expect((await request('PATCH', path, owner.id, { ...quiz, hiddenFromLibrary: false }, revision)).status).toBe(412)
    const legacy = await request('PATCH', path, owner.id, quiz, activityEtag(saved))
    expect(quizResponseSchema.parse(await legacy.json()).quiz.hiddenFromLibrary).toBe(true)
    for (const url of [search, '/api/library']) {
      expect(libraryListResponseSchema.parse(await (await request('GET', url)).json()).quizzes).toEqual([])
    }
    expect((await request('GET', library)).status).toBe(404)
    expect((await request('POST', `/api/library/${publicNumber}/take`, other.id)).status).toBe(404)
    expect(await (await request('GET', '/api/quizzes', owner.id)).json()).toMatchObject({ quizzes: [{ id }] })
    const direct = await request('GET', `/api/play/${shareToken}`)
    expect(direct.status).toBe(200)
    expect(await direct.text()).not.toContain('hiddenFromLibrary')
    const byCode = await request('POST', '/api/play/resolve-code', undefined, { code: joinCode })
    expect(await byCode.json()).toEqual({ shareToken })
    const published = await request('PATCH', path, owner.id, { ...quiz, hiddenFromLibrary: false }, activityEtag(legacy))
    expect(published.status).toBe(200)
    expect((await request('GET', library)).status).toBe(200)
    expect((await request('POST', `/api/library/${publicNumber}/take`, other.id)).status).toBe(201)
    const copy = await prisma.quiz.findFirstOrThrow({ where: { teacherId: other.id } })
    expect(copy.isPublic).toBe(false)
  })
})
