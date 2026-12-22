import { randomUUID } from 'node:crypto'
import type {
  ComboInput,
  FlipPairsInput,
  MissingLettersInput,
  PuzzleInput,
  QuizInput,
  QuizQuestion,
  RankOrderInput,
  ShortAnswerInput,
} from '@nataskium/shared/schemas'
import { AppError, ExternalServiceError, UnauthorizedError } from '../errors'
import { assertNever } from '../utils'

const COPY_CONCURRENCY = 4
const SERVICE_UNAVAILABLE_STATUS = 503

type ImagePair = { from: string; to: string }

export type ActivityImageCopier = {
  copyFile(fromImageId: string, toImageId: string): Promise<void>
  // false — аккаунт удалён до записи строки.
  createRow(imageId: string, teacherId: string): Promise<boolean>
  // Возвращает подтверждённо удалённые id. void означает, что удалены все переданные строки.
  deleteRows(imageIds: readonly string[]): Promise<readonly string[] | void>
  removeFiles(imageIds: readonly string[]): Promise<void>
}

export type ActivityImageCopyDeps = {
  imageCopier: ActivityImageCopier | null
  generateId?: () => string
}

type ImageInputs = {
  quiz: QuizInput
  flippairs: FlipPairsInput
  puzzle: PuzzleInput
  rankorder: RankOrderInput
  shortanswer: ShortAnswerInput
  missingletters: MissingLettersInput
  combo: ComboInput
}

type RemapImageId = (id: string) => string

function remapImage<T extends { imageId: string | null }>(item: T, remap: RemapImageId): T {
  return item.imageId === null ? item : { ...item, imageId: remap(item.imageId) }
}

function remapQuizQuestion(question: QuizQuestion, remap: RemapImageId): QuizQuestion {
  return { ...remapImage(question, remap), options: question.options.map((option) => remapImage(option, remap)) }
}

const remapImages: { [K in keyof ImageInputs]: (input: ImageInputs[K], remap: RemapImageId) => ImageInputs[K] } = {
  quiz: (input, remap) => ({ ...input, questions: input.questions.map((question) => remapQuizQuestion(question, remap)) }),
  flippairs: (input, remap) => ({ ...input, cards: input.cards.map((card) => remapImage(card, remap)) }),
  puzzle: (input, remap) => ({ ...input, content: remapImage(input.content, remap) }),
  rankorder: (input, remap) => ({ ...input, items: input.items.map((item) => remapImage(item, remap)) }),
  shortanswer: (input, remap) => ({ ...input, questions: input.questions.map((question) => remapImage(question, remap)) }),
  missingletters: (input, remap) => {
    if (input.content.format === 'text') return input
    const items = input.content.items.map((item) => remapImage(item, remap))
    return { ...input, content: { ...input.content, items } }
  },
  combo: (input, remap) => ({
    ...input,
    blocks: input.blocks.map((block) => {
      switch (block.kind) {
        case 'quiz':
          return { ...block, question: remapQuizQuestion(block.question, remap) }
        case 'shortanswer':
          return { ...block, question: remapImage(block.question, remap) }
        case 'missingletters':
          return { ...block, item: remapImage(block.item, remap) }
        case 'rankorder':
          return {
            ...block,
            content: {
              ...block.content,
              items: block.content.items.map((item) => remapImage(item, remap)),
            },
          }
        case 'truefalse':
        case 'anagram':
          return block
        default:
          return assertNever(block)
      }
    }),
  }),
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
      if (created) return
      // Аккаунт удалён. Строка не создана, поэтому deleteDetached не вернёт этот файл.
      try {
        await copier.removeFiles([pair.to])
      } catch {
        // Резерв в очереди удалений остаётся до фоновой очистки.
      }
      throw new UnauthorizedError()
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
    // Подтверждение COMMIT могло потеряться. Привязанные к сохранённой копии файлы надо оставить.
    const deleted = await copier.deleteRows(imageIds)
    const confirmed = deleted ?? imageIds
    if (confirmed.length) await copier.removeFiles(confirmed)
  } catch {
    // При недоступной БД удаление откладываем до фоновой очистки.
  }
}

export async function createCopyWithImages<K extends keyof ImageInputs>(
  { imageCopier, generateId = randomUUID }: ActivityImageCopyDeps,
  teacherId: string,
  type: K,
  source: NoInfer<ImageInputs[K]>,
  create: (input: NoInfer<ImageInputs[K]>) => Promise<{ id: string }>,
): Promise<{ id: string }> {
  const pairs: ImagePair[] = []
  // Даже повторяющийся исходный id получает отдельную копию для каждого поля.
  const input = remapImages[type](source, (from) => {
    const to = generateId()
    pairs.push({ from, to })
    return to
  })
  if (pairs.length === 0) return create(input)
  if (imageCopier === null) throw imageStorageUnavailable()

  try {
    await copyImages(imageCopier, teacherId, pairs)
    return await create(input)
  } catch (error) {
    await discardCopies(imageCopier, pairs.map(({ to }) => to))
    throw error
  }
}
