import { type AnagramInput, type CrosswordInput, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { makeAnagramRepository } from '../src/features/anagram'
import { makeComboRepository } from '../src/features/combo'
import { makeCrosswordRepository } from '../src/features/crossword'
import { makeFillBlanksRepository } from '../src/features/fillBlanks'
import { makeFlipPairsRepository } from '../src/features/flipPairs'
import { makeMissingLettersRepository } from '../src/features/missingLetters'
import { makeRankOrderRepository } from '../src/features/rankOrder'
import { Prisma } from '../src/generated/prisma/client'
import type { ActivityRow } from '../src/shared/infrastructure'

const TEACHER = 'teacher'
const ID = '00000000-0000-4000-8000-000000000001'
const TOKEN = 't'.repeat(22)
const NOW = new Date('2026-12-24T08:00:00.000Z')
const ITEMS = [{ word: 'Париж', hint: 'Столица' }, { word: 'Сена', hint: 'Река' }]
const SETTINGS = {
  title: 'Слова',
  showAnswers: true,
  gradingScale: null,
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: DEFAULT_INTRO_THEME_KEY,
} as const
const INPUT: AnagramInput = { ...SETTINGS, shuffleQuestions: true, items: ITEMS }
const CONTENT: CrosswordInput['content'] = {
  width: 3,
  height: 3,
  words: [
    { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
    { word: 'Ток', clue: 'Электричество', row: 0, col: 2, direction: 'down' },
    { word: 'Сок', clue: 'Напиток', row: 2, col: 0, direction: 'across' },
  ],
}
const CROSSWORD_INPUT: CrosswordInput = { ...SETTINGS, content: CONTENT }
const ROW: ActivityRow = {
  id: ID,
  title: 'Слова',
  shareToken: TOKEN,
  joinCode: '1234',
  isPublic: true,
  showAnswers: true,
  shuffleQuestions: true,
  gradingScale: null,
  customGradingScale: null,
  groupSlug: 'other',
  timerMode: 'none',
  timeLimitSeconds: null,
  introTheme: DEFAULT_INTRO_THEME_KEY,
  questions: ITEMS,
  createdAt: NOW,
  updatedAt: NOW,
}

function setup(row: ActivityRow | null = ROW) {
  const quiz = {
    count: vi.fn().mockResolvedValue(0),
    findFirst: vi.fn().mockResolvedValue(row),
    create: vi.fn().mockResolvedValue(row),
    updateManyAndReturn: vi.fn().mockResolvedValue(row === null ? [] : [row]),
    updateMany: vi.fn().mockResolvedValue({ count: row === null ? 0 : 1 }),
  }
  const prisma = { quiz, libraryGroup: { count: vi.fn().mockResolvedValue(1) } } as unknown as Prisma.TransactionClient
  return { quiz, prisma }
}

const prismaError = (code: string) => new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' })

describe('makeActivityRepository', () => {
  it('стиль, убранный из каталога, читается как стиль по умолчанию', async () => {
    const { prisma } = setup({ ...ROW, introTheme: 'removed-theme' })
    expect(await makeAnagramRepository(prisma).findOwned(ID, TEACHER)).toMatchObject({ introTheme: DEFAULT_INTRO_THEME_KEY, items: ITEMS })
  })

  it('содержимое не по схеме — внутренняя ошибка с id, но без текста задания', async () => {
    const { prisma } = setup({ ...ROW, questions: [{ word: 'секретное слово' }] })
    const error = await makeAnagramRepository(prisma).findOwned(ID, TEACHER).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe(`Stored anagram ${ID} does not match the anagram schema`)
  })

  it.each([
    ['anagram', (prisma: Prisma.TransactionClient) => makeAnagramRepository(prisma).updateOwned(ID, TEACHER, INPUT), makeAnagramRepository, { questions: ITEMS, shuffleQuestions: true }],
    ['crossword', (prisma: Prisma.TransactionClient) => makeCrosswordRepository(prisma).updateOwned(ID, TEACHER, CROSSWORD_INPUT), makeCrosswordRepository, { questions: CONTENT }],
  ] as const)('%s: каждый запрос ограничен своим типом, владельцем и неудалёнными', async (type, update, makeRepository, columns) => {
    const { quiz, prisma } = setup(null)
    const repository = makeRepository(prisma)
    await repository.findOwned(ID, TEACHER)
    await update(prisma)
    await repository.softDeleteOwned(ID, TEACHER)
    const owned = expect.objectContaining({ id: ID, teacherId: TEACHER, type, deletedAt: null })
    for (const method of [quiz.findFirst, quiz.updateManyAndReturn, quiz.updateMany]) {
      expect(method).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ where: owned }))
    }
    expect(quiz.updateManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining(columns) }))
    await repository.findByShareToken(TOKEN)
    expect(quiz.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({ where: { shareToken: TOKEN, type, deletedAt: null } }))
  })

  it('пропуски: лишнее поле в сохранённом содержимом — ошибка чтения, а не молчаливый пропуск', async () => {
    const content = { segments: ['Столица — ', ', река — ', '.'], blanks: ['Париж', 'Сена'] }
    const read = (questions: object) =>
      makeFillBlanksRepository(setup({ ...ROW, questions } as ActivityRow).prisma).findOwned(ID, TEACHER)
    expect(await read(content)).toMatchObject(content)
    await expect(read({ ...content, extra: 1 })).rejects.toThrow(`Stored fill-blanks ${ID} does not match the fill-blanks schema`)
  })

  it('тип без оценки не читает колонку собственной шкалы', async () => {
    const cards = [{ text: 'Кот', imageId: null }, { text: 'Пёс', imageId: null }]
    const row = { ...ROW, showAnswers: false, gradingScale: null, customGradingScale: [], questions: cards } as ActivityRow
    const stored = await makeFlipPairsRepository(setup(row).prisma).findOwned(ID, TEACHER)
    expect(stored).toMatchObject({ cards })
    expect(stored).not.toHaveProperty('customGradingScale')
  })

  it('пропущенные буквы: в тексте перемешивание выключено, что бы ни лежало в колонке', async () => {
    const gaps = [{ start: 1, end: 2, distractors: ['а'] }, { start: 3, end: 4, distractors: ['а'] }]
    const content = { format: 'text', answerMode: 'choices', text: 'молоко', gaps }
    const row = { ...ROW, shuffleQuestions: true, questions: content } as ActivityRow
    const { quiz, prisma } = setup(row)
    const missingLetters = makeMissingLettersRepository(prisma)
    const stored = await missingLetters.findOwned(ID, TEACHER)
    expect(stored).toMatchObject({ shuffleQuestions: false, content })
    await missingLetters.updateOwned(ID, TEACHER, { ...stored!, shuffleQuestions: true })
    expect(quiz.updateManyAndReturn.mock.calls[0]?.[0].data).toMatchObject({ shuffleQuestions: false, questions: content })
  })

  it.each([
    { label: 'rank order', make: makeRankOrderRepository },
    { label: 'combo', make: makeComboRepository },
    { label: 'missing letters', make: makeMissingLettersRepository },
  ])('испорченное содержимое — ошибка чтения: $label', async ({ label, make }) => {
    const { prisma } = setup({ ...ROW, questions: { broken: true } })
    await expect(make(prisma).findOwned(ID, TEACHER)).rejects.toThrow(`Stored ${label} ${ID} does not match the ${label} schema`)
  })

  it('занятый код — null, исчезнувшая ссылка — referenceMissing, остальное пробрасывается', async () => {
    const { quiz, prisma } = setup()
    const create = () => makeAnagramRepository(prisma).create(TEACHER, INPUT, TOKEN, '1234')
    quiz.create.mockRejectedValueOnce(prismaError('P2002'))
    expect(await create()).toBeNull()
    quiz.create.mockRejectedValueOnce(prismaError('P2003'))
    expect(await create()).toBe('referenceMissing')
    quiz.create.mockRejectedValueOnce(new Error('connection lost'))
    await expect(create()).rejects.toThrow('connection lost')
  })
})
