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
  PUZZLE_ACTIVITY,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  type LibraryTakeResponse,
  type MatchingInput,
  type MissingLettersInput,
  type PuzzleInput,
  type QuizInput,
  type RankOrderInput,
  type ShortAnswerInput,
  type TrueFalseInput,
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

function assertCopySourceIsWritable(number: number, type: typeof QUIZ_ACTIVITY | typeof COMBO_ACTIVITY, source: QuizInput | ComboInput): void {
  const parsed = type === QUIZ_ACTIVITY
    ? quizWriteInputSchema.safeParse(source)
    : comboWriteInputSchema.safeParse(source)
  if (!parsed.success) throw new AppError(UNPROCESSABLE_ENTITY_STATUS, `Library activity ${number} contains duplicate answer options`)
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

function parsePuzzleCopySource(number: number, row: LibraryQuizCopyRow): PuzzleInput {
  const parsed = puzzleInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: row.introTheme,
    content: row.questions,
  })
  if (!parsed.success) throw new Error(`Library puzzle ${number} does not match the puzzle schema`)
  return parsed.data
}

function parseRankOrderCopySource(number: number, row: LibraryQuizCopyRow): RankOrderInput {
  const content = rankOrderContentSchema.safeParse(row.questions)
  if (!content.success) throw new Error(`Library rank order #${number} does not match the rank order content schema`)
  const parsed = rankOrderInputSchema.safeParse({
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale ?? null,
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

export function makeTakeLibraryQuiz(deps: TakeLibraryQuizDeps) {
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

    const created = await createCopyWithImages(deps, teacherId, FLIP_PAIRS_ACTIVITY, source, (input) =>
      deps.createFlipPairs(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: FLIP_PAIRS_ACTIVITY }
  }

  async function takeQuiz(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseCopySource(number, row)
    assertCopySourceIsWritable(number, QUIZ_ACTIVITY, source)
    // Раньше копирования файлов: сверх лимита копировать незачем. createQuiz проверит лимит ещё раз
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const created = await createCopyWithImages(deps, teacherId, QUIZ_ACTIVITY, source, (input) =>
      deps.createQuiz(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: QUIZ_ACTIVITY }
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

  async function takePuzzle(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parsePuzzleCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const created = await createCopyWithImages(deps, teacherId, PUZZLE_ACTIVITY, source, (input) =>
      deps.createPuzzle(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: PUZZLE_ACTIVITY }
  }

  async function takeRankOrder(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseRankOrderCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const created = await createCopyWithImages(deps, teacherId, RANK_ORDER_ACTIVITY, source, (input) =>
      deps.createRankOrder(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: RANK_ORDER_ACTIVITY }
  }

  async function takeShortAnswer(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseShortAnswerCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const created = await createCopyWithImages(deps, teacherId, SHORT_ANSWER_ACTIVITY, source, (input) =>
      deps.createShortAnswer(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: SHORT_ANSWER_ACTIVITY }
  }

  async function takeMissingLetters(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseMissingLettersCopySource(number, row)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const created = await createCopyWithImages(deps, teacherId, MISSING_LETTERS_ACTIVITY, source, (input) =>
      deps.createMissingLetters(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: MISSING_LETTERS_ACTIVITY }
  }

  async function takeCombo(teacherId: string, number: number, row: LibraryQuizCopyRow): Promise<LibraryTakeResponse> {
    const source = parseComboCopySource(number, row)
    assertCopySourceIsWritable(number, COMBO_ACTIVITY, source)
    if ((await deps.countQuizzes(teacherId)) >= MAX_QUIZZES_PER_TEACHER) throw quizLimitReached()

    const created = await createCopyWithImages(deps, teacherId, COMBO_ACTIVITY, source, (input) =>
      deps.createCombo(teacherId, input, { isPublic: false }),
    )
    return { quizId: created.id, type: COMBO_ACTIVITY }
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
      case PUZZLE_ACTIVITY:
        return takePuzzle(teacherId, number, row)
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
