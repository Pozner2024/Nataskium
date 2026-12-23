import {
  type ActivityKind,
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  type ComboInput,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  FLIP_PAIRS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  MATCHING_ACTIVITY,
  MAX_QUIZZES_PER_TEACHER,
  MISSING_LETTERS_ACTIVITY,
  PUZZLE_ACTIVITY,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  type LibraryTakeResponse,
  type QuizInput,
  anagramInputSchema,
  comboInputSchema,
  comboWriteInputSchema,
  crosswordInputSchema,
  fillBlanksContentSchema,
  fillBlanksInputSchema,
  flipPairsInputSchema,
  groupSortInputSchema,
  matchingInputSchema,
  missingLettersInputSchema,
  puzzleInputSchema,
  quizInputSchema,
  quizWriteInputSchema,
  rankOrderContentSchema,
  rankOrderInputSchema,
  shortAnswerInputSchema,
  timerFromColumns,
  trueFalseInputSchema,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import type { z } from 'zod'
import { convertActivity } from '@nataskium/shared/template-switch'
import { createCopyWithImages, createConvertedActivityCopy, parseStoredActivityRow, type ActivityImageCopyDeps, type RawActivityRow } from '../../../shared/application'
import { AppError } from '../../../shared/errors'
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
  LibraryCreatePuzzleCopy,
  LibraryCreateRankOrderCopy,
  LibraryCreateShortAnswerCopy,
  LibraryCreateTrueFalseCopy,
  LibraryCreateWordSearchCopy,
  LibraryQuizCopyRow,
  LibraryRepository,
} from '../types'
import { libraryNotFound, quizLimitReached } from './libraryErrors'

const BAD_REQUEST_STATUS = 400
const UNPROCESSABLE_ENTITY_STATUS = 422

export type TakeLibraryQuizDeps = ActivityImageCopyDeps & {
  library: LibraryRepository
  countQuizzes: (teacherId: string) => Promise<number>
  createQuiz: LibraryCreateCopy
  createMatching: LibraryCreateMatchingCopy
  createTrueFalse: LibraryCreateTrueFalseCopy
  createFillBlanks: LibraryCreateFillBlanksCopy
  createGroupSort: LibraryCreateGroupSortCopy
  createAnagram: LibraryCreateAnagramCopy
  createFlipPairs: LibraryCreateFlipPairsCopy
  createPuzzle: LibraryCreatePuzzleCopy
  createCrossword: LibraryCreateCrosswordCopy
  createWordSearch: LibraryCreateWordSearchCopy
  createRankOrder: LibraryCreateRankOrderCopy
  createShortAnswer: LibraryCreateShortAnswerCopy
  createMissingLetters: LibraryCreateMissingLettersCopy
  createCombo: LibraryCreateComboCopy
}

// Строка, не прошедшая схему, — рассинхрон данных и кода: внутренняя ошибка (500), а не ошибка клиента
function parseSource<T>(schema: z.ZodType<T>, number: number, kind: string, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new Error(`Library ${kind} ${number} does not match the ${kind} schema`)
  return parsed.data
}

// Общие колонки: common — у всех типов, graded — у оцениваемых, shuffled — ещё и со случайным порядком вопросов.
// Схемы строгие, поэтому лишних полей типу не передаём
function settingsOf(row: LibraryQuizCopyRow) {
  const common = {
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
  }
  const graded = { ...common, customGradingScale: row.customGradingScale ?? null }
  return { common, graded, shuffled: { ...graded, shuffleQuestions: Boolean(row.shuffleQuestions) } }
}

function assertCopySourceIsWritable(number: number, schema: z.ZodType, source: QuizInput | ComboInput): void {
  if (schema.safeParse(source).success) return
  throw new AppError(UNPROCESSABLE_ENTITY_STATUS, `Library activity ${number} contains duplicate answer options`)
}

const PRIVATE_COPY = { isPublic: false }

export function makeTakeLibraryQuiz(deps: TakeLibraryQuizDeps) {
  // Раньше копирования файлов: сверх лимита копировать незачем. Создание проверит общий лимит ещё раз
  async function assertBelowLimit(teacherId: string): Promise<void> {
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()
  }

  async function takeSame(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<{ id: string }> {
    const { common, graded, shuffled } = settingsOf(row)
    switch (row.type) {
      case MATCHING_ACTIVITY: {
        const source = parseSource(matchingInputSchema, number, 'matching', { ...graded, pairs: row.questions })
        await assertBelowLimit(teacherId)
        return deps.createMatching(teacherId, source, PRIVATE_COPY)
      }
      case TRUE_FALSE_ACTIVITY: {
        const source = parseSource(trueFalseInputSchema, number, 'true-false', { ...shuffled, items: row.questions })
        await assertBelowLimit(teacherId)
        return deps.createTrueFalse(teacherId, source, PRIVATE_COPY)
      }
      case FILL_BLANKS_ACTIVITY: {
        const { segments, blanks } = parseSource(fillBlanksContentSchema, number, 'fill-blanks', row.questions)
        const source = parseSource(fillBlanksInputSchema, number, 'fill-blanks', { ...graded, segments, blanks })
        await assertBelowLimit(teacherId)
        return deps.createFillBlanks(teacherId, source, PRIVATE_COPY)
      }
      case GROUP_SORT_ACTIVITY: {
        const source = parseSource(groupSortInputSchema, number, 'group-sort', { ...graded, groups: row.questions })
        await assertBelowLimit(teacherId)
        return deps.createGroupSort(teacherId, source, PRIVATE_COPY)
      }
      case ANAGRAM_ACTIVITY: {
        const source = parseSource(anagramInputSchema, number, 'anagram', { ...shuffled, items: row.questions })
        await assertBelowLimit(teacherId)
        return deps.createAnagram(teacherId, source, PRIVATE_COPY)
      }
      case CROSSWORD_ACTIVITY: {
        const source = parseSource(crosswordInputSchema, number, 'crossword', { ...graded, content: row.questions })
        await assertBelowLimit(teacherId)
        return deps.createCrossword(teacherId, source, PRIVATE_COPY)
      }
      case WORD_SEARCH_ACTIVITY: {
        const source = parseSource(wordSearchInputSchema, number, 'word search', { ...graded, content: row.questions })
        await assertBelowLimit(teacherId)
        return deps.createWordSearch(teacherId, source, PRIVATE_COPY)
      }
      case FLIP_PAIRS_ACTIVITY: {
        const source = parseSource(flipPairsInputSchema, number, 'flip-pairs', { ...common, cards: row.questions })
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createFlipPairs(teacherId, input, PRIVATE_COPY))
      }
      case PUZZLE_ACTIVITY: {
        const source = parseSource(puzzleInputSchema, number, 'puzzle', { ...common, content: row.questions })
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createPuzzle(teacherId, input, PRIVATE_COPY))
      }
      case RANK_ORDER_ACTIVITY: {
        const content = parseSource(rankOrderContentSchema, number, 'rank order', row.questions)
        const source = parseSource(rankOrderInputSchema, number, 'rank order', { ...graded, ...content })
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createRankOrder(teacherId, input, PRIVATE_COPY))
      }
      case SHORT_ANSWER_ACTIVITY: {
        const source = parseSource(shortAnswerInputSchema, number, 'short answer', { ...shuffled, questions: row.questions })
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createShortAnswer(teacherId, input, PRIVATE_COPY))
      }
      case MISSING_LETTERS_ACTIVITY: {
        const source = parseSource(missingLettersInputSchema, number, 'missing letters', { ...shuffled, content: row.questions })
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createMissingLetters(teacherId, input, PRIVATE_COPY))
      }
      case COMBO_ACTIVITY: {
        const source = parseSource(comboInputSchema, number, 'combo', { ...shuffled, blocks: row.questions })
        assertCopySourceIsWritable(number, comboWriteInputSchema, source)
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createCombo(teacherId, input, PRIVATE_COPY))
      }
      case QUIZ_ACTIVITY: {
        const source = parseSource(quizInputSchema, number, 'quiz', { ...shuffled, questions: row.questions })
        assertCopySourceIsWritable(number, quizWriteInputSchema, source)
        await assertBelowLimit(teacherId)
        return createCopyWithImages(deps, teacherId, row.type, source, (input) => deps.createQuiz(teacherId, input, PRIVATE_COPY))
      }
      default:
        return assertNever(row.type)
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
    await assertBelowLimit(teacherId)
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
    const { id } = await takeSame(teacherId, number, row)
    return { quizId: id, type: row.type }
  }
}
