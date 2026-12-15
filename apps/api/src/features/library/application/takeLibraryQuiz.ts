import { randomUUID } from 'node:crypto'
import {
  type ActivityKind,
  ANAGRAM_ACTIVITY,
  type AnagramInput,
  COMBO_ACTIVITY,
  type ComboInput,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  type FillBlanksInput,
  FLIP_PAIRS_ACTIVITY,
  type FlipPairsInput,
  GROUP_SORT_ACTIVITY,
  type GroupSortInput,
  MATCHING_ACTIVITY,
  MAX_QUIZZES_PER_TEACHER,
  MISSING_LETTERS_ACTIVITY,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  type LibraryTakeResponse,
  type MatchingInput,
  type MissingLettersInput,
  type QuizInput,
  type RankOrderInput,
  type ShortAnswerInput,
  type TrueFalseInput,
  anagramInputSchema,
  comboInputSchema,
  crosswordInputSchema,
  fillBlanksContentSchema,
  fillBlanksInputSchema,
  flipPairsInputSchema,
  groupSortInputSchema,
  matchingInputSchema,
  missingLettersInputSchema,
  quizInputSchema,
  rankOrderContentSchema,
  rankOrderInputSchema,
  shortAnswerInputSchema,
  timerFromColumns,
  trueFalseInputSchema,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import { convertActivity } from '@nataskium/shared/template-switch'
import { createConvertedActivityCopy, parseStoredActivityRow, type RawActivityRow } from '../../../shared/application'
import { AppError, ExternalServiceError, UnauthorizedError } from '../../../shared/errors'
import { assertNever } from '../../../shared/utils'
import type {
  LibraryCreateAnagramCopy,
  LibraryCreateComboCopy,
  LibraryCreateCopy,
  LibraryCreateCrosswordCopy,
  LibraryCreateFillBlanksCopy,
  LibraryCreateFlipPairsCopy,
  LibraryCreateGroupSortCopy,
  LibraryCreateMatchingCopy,
  LibraryCreateMissingLettersCopy,
  LibraryCreateRankOrderCopy,
  LibraryCreateShortAnswerCopy,
  LibraryCreateTrueFalseCopy,
  LibraryCreateWordSearchCopy,
  LibraryImageCopier,
  LibraryQuizCopyRow,
  LibraryRepository,
} from '../types'
import { imageStorageUnavailable, libraryNotFound, quizLimitReached } from './libraryErrors'

// Не открываем сотни запросов к хранилищу разом: у задания бывает до ~350 картинок
const COPY_CONCURRENCY = 4
const BAD_REQUEST_STATUS = 400

export type TakeLibraryQuizDeps = {
  library: LibraryRepository
  countQuizzes: (teacherId: string) => Promise<number>
  // null — хранилище не настроено
  imageCopier: LibraryImageCopier | null
  createQuiz: LibraryCreateCopy
  createMatching: LibraryCreateMatchingCopy
  createTrueFalse: LibraryCreateTrueFalseCopy
  createFillBlanks: LibraryCreateFillBlanksCopy
  createGroupSort: LibraryCreateGroupSortCopy
  createAnagram: LibraryCreateAnagramCopy
  createFlipPairs: LibraryCreateFlipPairsCopy
  createCrossword: LibraryCreateCrosswordCopy
  createWordSearch: LibraryCreateWordSearchCopy
  createRankOrder: LibraryCreateRankOrderCopy
  createShortAnswer: LibraryCreateShortAnswerCopy
  createMissingLetters: LibraryCreateMissingLettersCopy
  createCombo: LibraryCreateComboCopy
  generateId?: () => string
}

type ImagePair = { from: string; to: string }

// Строка, не прошедшая схему, — рассинхрон данных и кода: внутренняя ошибка (500), а не ошибка клиента
function parseCopySource(number: number, row: LibraryQuizCopyRow): QuizInput {
  const parsed = quizInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    shuffleQuestions: Boolean(row.shuffleQuestions),
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    questions: row.questions,
  })
  if (!parsed.success) throw new Error(`Library quiz ${number} does not match the quiz schema`)
  return parsed.data
}

function parseMatchingCopySource(number: number, row: LibraryQuizCopyRow): MatchingInput {
  const parsed = matchingInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    pairs: row.questions,
  })
  if (!parsed.success) throw new Error(`Library matching ${number} does not match the matching schema`)
  return parsed.data
}

function parseTrueFalseCopySource(number: number, row: LibraryQuizCopyRow): TrueFalseInput {
  const parsed = trueFalseInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    shuffleQuestions: Boolean(row.shuffleQuestions),
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    items: row.questions,
  })
  if (!parsed.success) throw new Error(`Library true-false ${number} does not match the true-false schema`)
  return parsed.data
}

function parseFillBlanksCopySource(number: number, row: LibraryQuizCopyRow): FillBlanksInput {
  const content = fillBlanksContentSchema.safeParse(row.questions)
  if (!content.success) throw new Error(`Library fill-blanks ${number} does not match the fill-blanks schema`)

  const parsed = fillBlanksInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    segments: content.data.segments,
    blanks: content.data.blanks,
  })
  if (!parsed.success) throw new Error(`Library fill-blanks ${number} does not match the fill-blanks schema`)
  return parsed.data
}

function parseGroupSortCopySource(number: number, row: LibraryQuizCopyRow): GroupSortInput {
  const parsed = groupSortInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    groups: row.questions,
  })
  if (!parsed.success) throw new Error(`Library group-sort ${number} does not match the group-sort schema`)
  return parsed.data
}

function parseAnagramCopySource(number: number, row: LibraryQuizCopyRow): AnagramInput {
  const parsed = anagramInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    shuffleQuestions: Boolean(row.shuffleQuestions),
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    items: row.questions,
  })
  if (!parsed.success) throw new Error(`Library anagram ${number} does not match the anagram schema`)
  return parsed.data
}

function parseFlipPairsCopySource(number: number, row: LibraryQuizCopyRow): FlipPairsInput {
  const parsed = flipPairsInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    cards: row.questions,
  })
  if (!parsed.success) throw new Error(`Library flip-pairs ${number} does not match the flip-pairs schema`)
  return parsed.data
}

function remapFlipPairsImages(input: FlipPairsInput, newId: () => string): { input: FlipPairsInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const cards = input.cards.map((card) => {
    if (card.imageId === null) return card
    const to = newId()
    pairs.push({ from: card.imageId, to })
    return { ...card, imageId: to }
  })
  return { input: { ...input, cards }, pairs }
}

function parseRankOrderCopySource(number: number, row: LibraryQuizCopyRow): RankOrderInput {
  const content = rankOrderContentSchema.safeParse(row.questions)
  if (!content.success) throw new Error(`Library rank order #${number} does not match the rank order content schema`)
  const parsed = rankOrderInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    prompt: content.data.prompt,
    startLabel: content.data.startLabel,
    endLabel: content.data.endLabel,
    items: content.data.items,
  })
  if (!parsed.success) throw new Error(`Library rank order #${number} does not match the rank order schema`)
  return parsed.data
}

function remapRankOrderImages(input: RankOrderInput, newId: () => string): { input: RankOrderInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const items = input.items.map((item) => {
    if (item.imageId === null) return item
    const to = newId()
    pairs.push({ from: item.imageId, to })
    return { ...item, imageId: to }
  })
  return { input: { ...input, items }, pairs }
}

function parseShortAnswerCopySource(number: number, row: LibraryQuizCopyRow): ShortAnswerInput {
  const parsed = shortAnswerInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    shuffleQuestions: Boolean(row.shuffleQuestions),
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    questions: row.questions,
  })
  if (!parsed.success) throw new Error(`Library short answer #${number} does not match the short answer schema`)
  return parsed.data
}

function remapShortAnswerImages(input: ShortAnswerInput, newId: () => string): { input: ShortAnswerInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const questions = input.questions.map((question) => {
    if (question.imageId === null) return question
    const to = newId()
    pairs.push({ from: question.imageId, to })
    return { ...question, imageId: to }
  })
  return { input: { ...input, questions }, pairs }
}

function parseMissingLettersCopySource(number: number, row: LibraryQuizCopyRow): MissingLettersInput {
  const parsed = missingLettersInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    shuffleQuestions: Boolean(row.shuffleQuestions),
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    content: row.questions,
  })
  if (!parsed.success) throw new Error(`Library missing letters #${number} does not match the missing letters schema`)
  return parsed.data
}

function remapMissingLettersImages(
  input: MissingLettersInput,
  newId: () => string,
): { input: MissingLettersInput; pairs: ImagePair[] } {
  if (input.content.format !== 'words') return { input, pairs: [] }
  const pairs: ImagePair[] = []
  const items = input.content.items.map((item) => {
    if (item.imageId === null) return item
    const to = newId()
    pairs.push({ from: item.imageId, to })
    return { ...item, imageId: to }
  })
  return { input: { ...input, content: { ...input.content, items } }, pairs }
}

function parseComboCopySource(number: number, row: LibraryQuizCopyRow): ComboInput {
  const parsed = comboInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    shuffleQuestions: Boolean(row.shuffleQuestions),
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    blocks: row.questions,
  })
  if (!parsed.success) throw new Error(`Library combo #${number} does not match the combo schema`)
  return parsed.data
}

function remapComboImages(input: ComboInput, newId: () => string): { input: ComboInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const remap = (imageId: string | null): string | null => {
    if (imageId === null) return null
    const to = newId()
    pairs.push({ from: imageId, to })
    return to
  }
  const blocks = input.blocks.map((block) => {
    if (block.kind === 'quiz') {
      return {
        ...block,
        question: {
          ...block.question,
          imageId: remap(block.question.imageId),
          options: block.question.options.map((option) => ({ ...option, imageId: remap(option.imageId) })),
        },
      }
    }
    if (block.kind === 'shortanswer') {
      return {
        ...block,
        question: { ...block.question, imageId: remap(block.question.imageId) },
      }
    }
    return block
  })
  return { input: { ...input, blocks }, pairs }
}

// Каждой картинке — новый id: общие id нарушили бы «одна картинка — одно место», а удаление аккаунта автора
// удалило бы файлы у тех, кто взял копию
function remapImages(input: QuizInput, newId: () => string): { input: QuizInput; pairs: ImagePair[] } {
  const pairs: ImagePair[] = []
  const remap = (imageId: string | null): string | null => {
    if (imageId === null) return null
    const to = newId()
    pairs.push({ from: imageId, to })
    return to
  }
  const questions = input.questions.map((question) => ({
    ...question,
    imageId: remap(question.imageId),
    options: question.options.map((option) => ({ ...option, imageId: remap(option.imageId) })),
  }))
  return { input: { ...input, questions }, pairs }
}

// После первой ошибки новые элементы не берутся, но уже начатые дожидаются: иначе чистка шла бы параллельно с копированием
async function forEachLimited<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const failures: unknown[] = []
  const worker = async () => {
    while (failures.length === 0 && next < items.length) {
      const item = items[next]
      next += 1
      if (item === undefined) return
      try {
        await work(item)
      } catch (error) {
        failures.push(error)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  if (failures.length > 0) throw failures[0]
}

async function attemptCleanup(step: () => Promise<void>): Promise<void> {
  try {
    await step()
  } catch (error) {
    console.error('Library copy cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}

// Строки удаляются раньше файлов: строка без файла хуже файла без строки (его найдёт сверка хранилища).
// Шаги независимы: сбой удаления строк не должен оставлять файлы
async function discardCopies(copier: LibraryImageCopier, imageIds: readonly string[]): Promise<void> {
  if (imageIds.length === 0) return
  await attemptCleanup(() => copier.deleteRows(imageIds))
  await attemptCleanup(() => copier.removeFiles(imageIds))
}

async function copyImages(copier: LibraryImageCopier, teacherId: string, pairs: readonly ImagePair[]): Promise<void> {
  try {
    await forEachLimited(pairs, COPY_CONCURRENCY, async ({ from, to }) => {
      await copier.copyFile(from, to)
      // Сразу, а не на createQuiz: иначе для удалённого аккаунта скопировались бы все файлы задания
      if (!(await copier.createRow(to, teacherId))) throw new UnauthorizedError()
    })
  } catch (error) {
    if (!(error instanceof ExternalServiceError)) throw error
    console.error('ExternalServiceError', error.service, error.status)
    throw imageStorageUnavailable()
  }
}

export function makeTakeLibraryQuiz(deps: TakeLibraryQuizDeps) {
  const generateId = deps.generateId ?? randomUUID

  // Копия не публикуется в библиотеку: системное исключение из автопубликации (ADR-0005)
  async function createCopy(teacherId: string, input: QuizInput): Promise<LibraryTakeResponse> {
    const quiz = await deps.createQuiz(teacherId, input, { isPublic: false })
    return { quizId: quiz.id, type: 'quiz' }
  }

  // Картинок у сопоставления нет: копируется только содержимое. Лимит общий и проверяется ещё раз в createMatching
  async function takeMatching(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseMatchingCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const matching = await deps.createMatching(teacherId, source, { isPublic: false })
    return { quizId: matching.id, type: MATCHING_ACTIVITY }
  }

  // Картинок нет, ответы копируются в непубличную копию учителя. Лимит общий и проверяется ещё раз в createTrueFalse
  async function takeTrueFalse(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseTrueFalseCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const trueFalse = await deps.createTrueFalse(teacherId, source, { isPublic: false })
    return { quizId: trueFalse.id, type: TRUE_FALSE_ACTIVITY }
  }

  // Картинок нет, сегменты и ответы копируются в непубличную копию учителя. Лимит общий и проверяется ещё раз в createFillBlanks
  async function takeFillBlanks(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseFillBlanksCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const fillBlanks = await deps.createFillBlanks(teacherId, source, { isPublic: false })
    return { quizId: fillBlanks.id, type: FILL_BLANKS_ACTIVITY }
  }

  async function takeGroupSort(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseGroupSortCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const groupSort = await deps.createGroupSort(teacherId, source, { isPublic: false })
    return { quizId: groupSort.id, type: GROUP_SORT_ACTIVITY }
  }

  async function takeAnagram(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseAnagramCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const anagram = await deps.createAnagram(teacherId, source, { isPublic: false })
    return { quizId: anagram.id, type: ANAGRAM_ACTIVITY }
  }

  async function takeFlipPairs(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseFlipPairsCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const { input, pairs } = remapFlipPairsImages(source, generateId)
    const { imageCopier } = deps
    if (pairs.length > 0 && imageCopier === null) throw imageStorageUnavailable()
    if (imageCopier === null || pairs.length === 0) {
      const created = await deps.createFlipPairs(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: FLIP_PAIRS_ACTIVITY }
    }

    const newIds = pairs.map((pair) => pair.to)
    try {
      await copyImages(imageCopier, teacherId, pairs)
      const created = await deps.createFlipPairs(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: FLIP_PAIRS_ACTIVITY }
    } catch (error) {
      await discardCopies(imageCopier, newIds)
      throw error
    }
  }

  async function takeQuiz(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseCopySource(number, row)
    // Раньше копирования файлов: сверх лимита копировать незачем. createQuiz проверит лимит ещё раз
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const { input, pairs } = remapImages(source, generateId)
    const { imageCopier } = deps
    if (pairs.length > 0 && imageCopier === null) throw imageStorageUnavailable()
    if (imageCopier === null) return createCopy(teacherId, input)

    const newIds = pairs.map((pair) => pair.to)
    try {
      await copyImages(imageCopier, teacherId, pairs)
      return await createCopy(teacherId, input)
    } catch (error) {
      await discardCopies(imageCopier, newIds)
      throw error
    }
  }

  async function takeCrossword(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const parsed = crosswordInputSchema.safeParse({
      title: row.title,
      showAnswers: row.showAnswers,
      gradingScale: row.gradingScale,
      customGradingScale: row.customGradingScale ?? null,
      group: row.groupSlug,
      timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
      introTheme: row.introTheme,
      content: row.questions,
    })
    if (!parsed.success) throw new Error(`Library crossword #${number} does not match the crossword schema`)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const created = await deps.createCrossword(teacherId, parsed.data, { isPublic: false })
    return { quizId: created.id, type: CROSSWORD_ACTIVITY }
  }

  async function takeWordSearch(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const parsed = wordSearchInputSchema.safeParse({
      title: row.title,
      showAnswers: row.showAnswers,
      gradingScale: row.gradingScale,
      customGradingScale: row.customGradingScale ?? null,
      group: row.groupSlug,
      timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
      introTheme: row.introTheme,
      content: row.questions,
    })
    if (!parsed.success) throw new Error(`Library word search #${number} does not match the word search schema`)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    const created = await deps.createWordSearch(teacherId, parsed.data, { isPublic: false })
    return { quizId: created.id, type: WORD_SEARCH_ACTIVITY }
  }

  async function takeRankOrder(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseRankOrderCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const { input, pairs } = remapRankOrderImages(source, generateId)
    const { imageCopier } = deps
    if (pairs.length > 0 && imageCopier === null) throw imageStorageUnavailable()
    if (imageCopier === null || pairs.length === 0) {
      const created = await deps.createRankOrder(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: RANK_ORDER_ACTIVITY }
    }

    const newIds = pairs.map((pair) => pair.to)
    try {
      await copyImages(imageCopier, teacherId, pairs)
      const created = await deps.createRankOrder(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: RANK_ORDER_ACTIVITY }
    } catch (error) {
      await discardCopies(imageCopier, newIds)
      throw error
    }
  }

  async function takeShortAnswer(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseShortAnswerCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const { input, pairs } = remapShortAnswerImages(source, generateId)
    const { imageCopier } = deps
    if (pairs.length > 0 && imageCopier === null) throw imageStorageUnavailable()
    if (imageCopier === null || pairs.length === 0) {
      const created = await deps.createShortAnswer(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: SHORT_ANSWER_ACTIVITY }
    }

    const newIds = pairs.map((pair) => pair.to)
    try {
      await copyImages(imageCopier, teacherId, pairs)
      const created = await deps.createShortAnswer(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: SHORT_ANSWER_ACTIVITY }
    } catch (error) {
      await discardCopies(imageCopier, newIds)
      throw error
    }
  }

  async function takeMissingLetters(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseMissingLettersCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const { input, pairs } = remapMissingLettersImages(source, generateId)
    const { imageCopier } = deps
    if (pairs.length > 0 && imageCopier === null) throw imageStorageUnavailable()
    if (imageCopier === null || pairs.length === 0) {
      const created = await deps.createMissingLetters(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: MISSING_LETTERS_ACTIVITY }
    }

    const newIds = pairs.map((pair) => pair.to)
    try {
      await copyImages(imageCopier, teacherId, pairs)
      const created = await deps.createMissingLetters(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: MISSING_LETTERS_ACTIVITY }
    } catch (error) {
      await discardCopies(imageCopier, newIds)
      throw error
    }
  }

  async function takeCombo(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseComboCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const { input, pairs } = remapComboImages(source, generateId)
    const { imageCopier } = deps
    if (pairs.length > 0 && imageCopier === null) throw imageStorageUnavailable()
    if (imageCopier === null || pairs.length === 0) {
      const created = await deps.createCombo(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: COMBO_ACTIVITY }
    }

    const newIds = pairs.map((pair) => pair.to)
    try {
      await copyImages(imageCopier, teacherId, pairs)
      const created = await deps.createCombo(teacherId, input, { isPublic: false })
      return { quizId: created.id, type: COMBO_ACTIVITY }
    } catch (error) {
      await discardCopies(imageCopier, newIds)
      throw error
    }
  }

  async function takeConverted(
    teacherId: string,
    number: number,
    row: LibraryQuizCopyRow,
    targetType: ActivityKind,
  ): Promise<LibraryTakeResponse> {
    const raw: RawActivityRow = {
      id: row.id ?? `library-${number}`,
      teacherId: row.teacherId ?? '',
      type: row.type,
      title: row.title,
      showAnswers: row.showAnswers,
      shuffleQuestions: Boolean(row.shuffleQuestions),
      gradingScale: typeof row.gradingScale === 'string' ? row.gradingScale : null,
      customGradingScale: row.customGradingScale ?? null,
      groupSlug: row.groupSlug,
      timerMode: row.timerMode,
      timeLimitSeconds: row.timeLimitSeconds,
      introTheme: row.introTheme,
      questions: row.questions,
      updatedAt: row.updatedAt ?? new Date(0),
    }
    const parsed = parseStoredActivityRow(raw)
    const seedKey = `${raw.id}:${raw.updatedAt.toISOString()}`
    const converted = convertActivity(parsed, targetType, seedKey)
    if (converted === null) {
      throw new AppError(BAD_REQUEST_STATUS, 'Cannot convert activity to this template')
    }
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
    return createConvertedActivityCopy(deps, teacherId, converted)
  }

  return async function takeLibraryQuiz(
    teacherId: string,
    number: number,
    targetType?: ActivityKind,
  ): Promise<LibraryTakeResponse> {
    const row = await deps.library.findForCopy(number)
    if (row === null) throw libraryNotFound()
    if (targetType !== undefined && targetType !== row.type) {
      return takeConverted(teacherId, number, row, targetType)
    }
    switch (row.type) {
      case MATCHING_ACTIVITY:
        return takeMatching(teacherId, number, row)
      case TRUE_FALSE_ACTIVITY:
        return takeTrueFalse(teacherId, number, row)
      case FILL_BLANKS_ACTIVITY:
        return takeFillBlanks(teacherId, number, row)
      case GROUP_SORT_ACTIVITY:
        return takeGroupSort(teacherId, number, row)
      case ANAGRAM_ACTIVITY:
        return takeAnagram(teacherId, number, row)
      case FLIP_PAIRS_ACTIVITY:
        return takeFlipPairs(teacherId, number, row)
      case CROSSWORD_ACTIVITY:
        return takeCrossword(teacherId, number, row)
      case WORD_SEARCH_ACTIVITY:
        return takeWordSearch(teacherId, number, row)
      case RANK_ORDER_ACTIVITY:
        return takeRankOrder(teacherId, number, row)
      case SHORT_ANSWER_ACTIVITY:
        return takeShortAnswer(teacherId, number, row)
      case MISSING_LETTERS_ACTIVITY:
        return takeMissingLetters(teacherId, number, row)
      case COMBO_ACTIVITY:
        return takeCombo(teacherId, number, row)
      case QUIZ_ACTIVITY:
        return takeQuiz(teacherId, number, row)
      default:
        return assertNever(row.type)
    }
  }
}
