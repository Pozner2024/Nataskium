import { randomUUID } from 'node:crypto'
import type {
  ActivityKind,
  AnagramInput,
  CrosswordInput,
  FillBlanksInput,
  FlipPairsInput,
  GroupSortInput,
  MatchingInput,
  MissingLettersInput,
  QuizInput,
  ShortAnswerInput,
  TrueFalseInput,
  WordSearchInput,
} from '@nataskium/shared/schemas'
import type { ConvertedActivity } from '@nataskium/shared/template-switch'
import { AppError, ExternalServiceError, UnauthorizedError } from '../errors'
import { assertNever } from '../utils'

const COPY_CONCURRENCY = 4
const SERVICE_UNAVAILABLE_STATUS = 503

type ImagePair = { from: string; to: string }

export type ActivityImageCopier = {
  copyFile(fromImageId: string, toImageId: string): Promise<void>
  createRow(imageId: string, teacherId: string): Promise<boolean>
  deleteRows(imageIds: readonly string[]): Promise<void>
  removeFiles(imageIds: readonly string[]): Promise<void>
}

export type ActivityCopyCreators = {
  createQuiz: (teacherId: string, input: QuizInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createMatching: (teacherId: string, input: MatchingInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createTrueFalse: (teacherId: string, input: TrueFalseInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createFillBlanks: (teacherId: string, input: FillBlanksInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createGroupSort: (teacherId: string, input: GroupSortInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createAnagram: (teacherId: string, input: AnagramInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createFlipPairs: (teacherId: string, input: FlipPairsInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createCrossword: (teacherId: string, input: CrosswordInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createWordSearch: (teacherId: string, input: WordSearchInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createShortAnswer: (teacherId: string, input: ShortAnswerInput, options: { isPublic: boolean }) => Promise<{ id: string }>
  createMissingLetters: (
    teacherId: string,
    input: MissingLettersInput,
    options: { isPublic: boolean },
  ) => Promise<{ id: string }>
}

export type CreateConvertedCopyDeps = ActivityCopyCreators & {
  imageCopier: ActivityImageCopier | null
  generateId?: () => string
}

function imageStorageUnavailable(): AppError {
  return new AppError(SERVICE_UNAVAILABLE_STATUS, 'Image storage is not configured')
}

// После первой ошибки новые элементы не берутся, но уже начатые дожидаются: иначе чистка шла бы параллельно с копированием
async function runWithLimit<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let nextIndex = 0
  const failures: unknown[] = []
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (failures.length === 0 && nextIndex < items.length) {
      const current = items[nextIndex]
      nextIndex += 1
      if (current === undefined) return
      try {
        await work(current)
      } catch (error) {
        failures.push(error)
      }
    }
  })
  await Promise.all(workers)
  if (failures.length > 0) throw failures[0]
}

async function copyImages(copier: ActivityImageCopier, teacherId: string, pairs: readonly ImagePair[]): Promise<void> {
  try {
    await runWithLimit(pairs, COPY_CONCURRENCY, async (pair) => {
      await copier.copyFile(pair.from, pair.to)
      const created = await copier.createRow(pair.to, teacherId)
      if (!created) throw new UnauthorizedError()
    })
  } catch (error) {
    if (!(error instanceof ExternalServiceError)) throw error
    console.error('ExternalServiceError', error.service, error.status)
    throw imageStorageUnavailable()
  }
}

async function discardCopies(copier: ActivityImageCopier, imageIds: readonly string[]): Promise<void> {
  if (imageIds.length === 0) return
  try {
    await copier.deleteRows(imageIds)
  } catch {
    // Лучшее усилие: суточная очистка картинок подберёт несвязанные строки
  }
  try {
    await copier.removeFiles(imageIds)
  } catch {
    // Суточная сверка хранилища уберёт осиротевшие файлы
  }
}

function remapQuizImages(source: QuizInput, generateId: () => string): { input: QuizInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const remap = (imageId: string | null): string | null => {
    if (imageId === null) return null
    const next = generateId()
    pairs.push({ from: imageId, to: next })
    return next
  }
  const questions = source.questions.map((question) => ({
    ...question,
    imageId: remap(question.imageId),
    options: question.options.map((option) => ({ ...option, imageId: remap(option.imageId) })),
  }))
  return { input: { ...source, questions }, pairs }
}

function remapFlipPairsImages(
  source: FlipPairsInput,
  generateId: () => string,
): { input: FlipPairsInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const cards = source.cards.map((card) => {
    if (card.imageId === null) return card
    const next = generateId()
    pairs.push({ from: card.imageId, to: next })
    return { ...card, imageId: next }
  })
  return { input: { ...source, cards }, pairs }
}

function remapShortAnswerImages(
  source: ShortAnswerInput,
  generateId: () => string,
): { input: ShortAnswerInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const questions = source.questions.map((question) => {
    if (question.imageId === null) return question
    const next = generateId()
    pairs.push({ from: question.imageId, to: next })
    return { ...question, imageId: next }
  })
  return { input: { ...source, questions }, pairs }
}

function remapMissingLettersImages(
  source: MissingLettersInput,
  generateId: () => string,
): { input: MissingLettersInput; pairs: ImagePair[] } {
  if (source.content.format === 'text') return { input: source, pairs: [] }
  const pairs: ImagePair[] = []
  const items = source.content.items.map((item) => {
    if (item.imageId === null) return item
    const next = generateId()
    pairs.push({ from: item.imageId, to: next })
    return { ...item, imageId: next }
  })
  return { input: { ...source, content: { ...source.content, items } }, pairs }
}

async function createWithImages(
  copier: ActivityImageCopier | null,
  teacherId: string,
  pairs: readonly ImagePair[],
  create: () => Promise<{ id: string }>,
): Promise<{ id: string }> {
  if (pairs.length > 0 && copier === null) throw imageStorageUnavailable()
  if (copier === null || pairs.length === 0) return create()

  const newIds = pairs.map((pair) => pair.to)
  try {
    await copyImages(copier, teacherId, pairs)
    return await create()
  } catch (error) {
    await discardCopies(copier, newIds)
    throw error
  }
}

export async function createConvertedActivityCopy(
  deps: CreateConvertedCopyDeps,
  teacherId: string,
  converted: ConvertedActivity,
): Promise<{ quizId: string; type: ActivityKind }> {
  const generateId = deps.generateId ?? randomUUID
  const opts = { isPublic: false }

  switch (converted.type) {
    case 'quiz': {
      const { input, pairs } = remapQuizImages(converted.input, generateId)
      const created = await createWithImages(deps.imageCopier, teacherId, pairs, () =>
        deps.createQuiz(teacherId, input, opts),
      )
      return { quizId: created.id, type: 'quiz' }
    }
    case 'matching': {
      const created = await deps.createMatching(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'matching' }
    }
    case 'truefalse': {
      const created = await deps.createTrueFalse(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'truefalse' }
    }
    case 'fillblanks': {
      const created = await deps.createFillBlanks(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'fillblanks' }
    }
    case 'groupsort': {
      const created = await deps.createGroupSort(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'groupsort' }
    }
    case 'anagram': {
      const created = await deps.createAnagram(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'anagram' }
    }
    case 'flippairs': {
      const { input, pairs } = remapFlipPairsImages(converted.input, generateId)
      const created = await createWithImages(deps.imageCopier, teacherId, pairs, () =>
        deps.createFlipPairs(teacherId, input, opts),
      )
      return { quizId: created.id, type: 'flippairs' }
    }
    case 'crossword': {
      const created = await deps.createCrossword(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'crossword' }
    }
    case 'wordsearch': {
      const created = await deps.createWordSearch(teacherId, converted.input, opts)
      return { quizId: created.id, type: 'wordsearch' }
    }
    case 'shortanswer': {
      const { input, pairs } = remapShortAnswerImages(converted.input, generateId)
      const created = await createWithImages(deps.imageCopier, teacherId, pairs, () =>
        deps.createShortAnswer(teacherId, input, opts),
      )
      return { quizId: created.id, type: 'shortanswer' }
    }
    case 'missingletters': {
      const { input, pairs } = remapMissingLettersImages(converted.input, generateId)
      const created = await createWithImages(deps.imageCopier, teacherId, pairs, () =>
        deps.createMissingLetters(teacherId, input, opts),
      )
      return { quizId: created.id, type: 'missingletters' }
    }
    default:
      return assertNever(converted)
  }
}
