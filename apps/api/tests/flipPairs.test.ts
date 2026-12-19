import type { FlipPairsInput } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { parseActivityOutput } from '../src/features/ai/application/parseActivityOutput'
import {
  makeCreateFlipPairs,
  makeDeleteFlipPairs,
  makeGetFlipPairs,
  makeUpdateFlipPairs,
  type FlipPairsImageFiles,
  type FlipPairsImageLinks,
  type FlipPairsRepository,
  type FlipPairsTransaction,
  type StoredFlipPairs,
} from '../src/features/flipPairs'
import { makeTakeLibraryQuiz, type LibraryQuizCopyRow, type LibraryRepository } from '../src/features/library'
import type { ActivityImageCopier } from '../src/shared/application'
import { makeGetPlayActivity } from '../src/features/play'
import { AppError, ExternalServiceError } from '../src/shared/errors'

const IMAGE_A = '11111111-1111-4111-8111-111111111111'
const IMAGE_B = '22222222-2222-4222-8222-222222222222'
const QUIZ_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const TEACHER_ID = 'teacher-1'

const INPUT: FlipPairsInput = {
  title: 'Животные',
  showAnswers: false,
  gradingScale: null,
  group: 'english',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  cards: [
    { text: 'Cat', imageId: IMAGE_A },
    { text: 'Dog', imageId: null },
  ],
}

const STORED: StoredFlipPairs = {
  ...INPUT,
  id: QUIZ_ID,
  shareToken: 'abcdefghijklmnopqrstuv',
  joinCode: '1234',
  createdAt: new Date('2026-12-04T10:00:00Z'),
  updatedAt: new Date('2026-12-04T10:00:00Z'),
}

function makeDeps(overrides: {
  repo?: Partial<FlipPairsRepository>
  images?: Partial<FlipPairsImageLinks>
  imageFiles?: Partial<FlipPairsImageFiles> | null
} = {}) {
  const flipPairs: FlipPairsRepository = {
    countByTeacher: vi.fn().mockResolvedValue(0),
    groupExists: vi.fn().mockResolvedValue(true),
    findOwned: vi.fn().mockResolvedValue(STORED),
    create: vi.fn().mockResolvedValue(STORED),
    updateOwned: vi.fn().mockResolvedValue(STORED),
    softDeleteOwned: vi.fn().mockResolvedValue(true),
    findByShareToken: vi.fn().mockResolvedValue(STORED),
    ...overrides.repo,
  }
  const images: FlipPairsImageLinks = {
    attach: vi.fn().mockResolvedValue(1),
    detachMissing: vi.fn().mockResolvedValue([]),
    ...overrides.images,
  }
  const imageFiles: FlipPairsImageFiles | null =
    overrides.imageFiles === null
      ? null
      : {
          deleteDetached: vi.fn().mockResolvedValue([]),
          removeFiles: vi.fn().mockResolvedValue(undefined),
          ...overrides.imageFiles,
        }
  const transaction: FlipPairsTransaction = (work) => work({ flipPairs, images })
  return { flipPairs, images, imageFiles, transaction }
}

describe('flipPairs CRUD', () => {
  it('createFlipPairs отклоняет чужую/неизвестную картинку и создаёт валидное задание', async () => {
    const badDeps = makeDeps({ images: { attach: vi.fn().mockResolvedValue(0) } })
    const createBad = makeCreateFlipPairs(badDeps)
    await expect(createBad(TEACHER_ID, INPUT)).rejects.toMatchObject({ status: 400, message: 'Unknown image' })

    const okDeps = makeDeps()
    const createOk = makeCreateFlipPairs(okDeps)
    const created = await createOk(TEACHER_ID, INPUT)
    expect(created.id).toBe(QUIZ_ID)
    expect(okDeps.images.attach).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID, [IMAGE_A])
  })

  it('getFlipPairs возвращает 404 для чужого задания и отдаёт своё', async () => {
    const notFound = makeGetFlipPairs(makeDeps({ repo: { findOwned: vi.fn().mockResolvedValue(null) } }).flipPairs)
    await expect(notFound('other-teacher', QUIZ_ID)).rejects.toMatchObject({ status: 404 })

    const getOwned = makeGetFlipPairs(makeDeps().flipPairs)
    const result = await getOwned(TEACHER_ID, QUIZ_ID)
    expect(result.id).toBe(QUIZ_ID)
    expect(result.cards[0]?.imageId).toBe(IMAGE_A)
    expect(result.cards[1]?.imageId).toBeNull()
  })

  it('только обновление отвязывает картинки, корзина сохраняет их', async () => {
    const deps = makeDeps({
      images: {
        attach: vi.fn().mockImplementation(async (_quizId: string, _teacherId: string, ids: string[]) => ids.length),
        detachMissing: vi.fn().mockResolvedValue([IMAGE_A]),
      },
      imageFiles: { deleteDetached: vi.fn().mockResolvedValue([IMAGE_A]) },
    })
    const update = makeUpdateFlipPairs(deps)
    await update(TEACHER_ID, QUIZ_ID, {
      ...INPUT,
      cards: [
        { text: 'Cat', imageId: null },
        { text: 'Dog', imageId: null },
      ],
    })
    expect(deps.imageFiles?.deleteDetached).toHaveBeenCalledWith([IMAGE_A])
    expect(deps.imageFiles?.removeFiles).toHaveBeenCalledWith([IMAGE_A])

    const remove = makeDeleteFlipPairs(deps)
    await remove(TEACHER_ID, QUIZ_ID)
    expect(deps.imageFiles?.deleteDetached).toHaveBeenCalledTimes(1)
    expect(deps.flipPairs.softDeleteOwned).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID)
  })
})

describe('getPlayActivity для flippairs', () => {
  it('удваивает колоду, назначает pairId и не утекает imageId/teacherId/shareToken', async () => {
    const getPlay = makeGetPlayActivity({
      quizzes: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      matchings: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      trueFalses: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      fillBlanks: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      groupSort: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      anagram: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      flipPairs: makeDeps().flipPairs,
      crossword: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      wordSearch: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      rankOrder: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      shortAnswer: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      missingLetters: { findByShareToken: async () => null },
      combo: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      imageUrl: (id) => `https://cdn.example.com/${id}.webp`,
      shuffle: (items) => [...items],
    })

    const result = await getPlay(STORED.shareToken)
    expect(result.type).toBe('flippairs')
    if (result.type !== 'flippairs') return
    expect(result.cards).toHaveLength(4)
    expect(result.cards.filter((c) => c.pairId === 0)).toHaveLength(2)
    expect(result.cards.filter((c) => c.pairId === 1)).toHaveLength(2)
    expect(result.cards.find((c) => c.pairId === 0)?.imageUrl).toBe(`https://cdn.example.com/${IMAGE_A}.webp`)
    expect('shareToken' in result).toBe(false)
    expect('imageId' in result.cards[0]!).toBe(false)
  })
})

describe('takeLibraryQuiz для flippairs', () => {
  it('копирует картинки в S3 и откатывает копии при ошибке копирования', async () => {
    const removeFiles = vi.fn().mockResolvedValue(undefined)
    const copyFile = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ExternalServiceError('memory-storage', 500))
    const source: LibraryQuizCopyRow = {
      type: 'flippairs',
      title: STORED.title,
      showAnswers: false,
      gradingScale: null,
      groupSlug: STORED.group,
      timerMode: 'none',
      timeLimitSeconds: null,
      introTheme: STORED.introTheme,
      questions: [
        { text: 'Cat', imageId: IMAGE_A },
        { text: 'Dog', imageId: IMAGE_B },
      ],
    }
    const library = {
      findForCopy: vi.fn().mockResolvedValue(source),
    } as unknown as LibraryRepository
    const imageCopier: ActivityImageCopier = {
      copyFile,
      createRow: vi.fn().mockResolvedValue(true),
      deleteRows: vi.fn().mockResolvedValue(undefined),
      removeFiles,
    }
    const take = makeTakeLibraryQuiz({
      library,
      countQuizzes: vi.fn().mockResolvedValue(0),
      imageCopier,
      createQuiz: vi.fn() as never,
      createMatching: vi.fn() as never,
      createTrueFalse: vi.fn() as never,
      createFillBlanks: vi.fn() as never,
      createGroupSort: vi.fn() as never,
      createAnagram: vi.fn() as never,
      createFlipPairs: vi.fn() as never,
      createPuzzle: vi.fn(),
      createCrossword: vi.fn() as never,
      createWordSearch: vi.fn() as never,
      createRankOrder: vi.fn() as never,
      createShortAnswer: vi.fn() as never,
      createMissingLetters: async () => ({ id: 'new-missing-letters-id' }),
      createCombo: vi.fn() as never,
    })

    await expect(take(TEACHER_ID, 42)).rejects.toBeInstanceOf(AppError)
    expect(copyFile).toHaveBeenCalledTimes(2)
    expect(removeFiles).toHaveBeenCalledTimes(1)
    expect(removeFiles.mock.calls[0]?.[0]).toHaveLength(2)
  })
})

describe('AI parseActivityOutput для flippairs', () => {
  it('парсит сгенерированные карточки и выставляет imageId: null', () => {
    const raw = JSON.stringify({
      title: 'Космос',
      cards: [{ text: 'Марс' }, { text: 'Венера' }, { text: 'Юпитер' }],
    })
    const parsed = parseActivityOutput(raw, {
      kind: 'flippairs',
      prompt: 'Планеты',
      ageRange: '9-11',
      count: 3,
      language: 'ru',
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok || parsed.data.kind !== 'flippairs') return
    expect(parsed.data.cards).toEqual([
      { text: 'Марс', imageId: null },
      { text: 'Венера', imageId: null },
      { text: 'Юпитер', imageId: null },
    ])
  })
})
