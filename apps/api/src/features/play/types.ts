import type { GradeThreshold, GradingScaleValue } from '@nataskium/shared/grading'
import type {
  ActivityKind,
  AnagramInput,
  ComboInput,
  CrosswordInput,
  FillBlanksInput,
  FlipPairsInput,
  GroupSortInput,
  MatchingInput,
  MissingLettersInput,
  PuzzleInput,
  QuizInput,
  RankOrderInput,
  ShortAnswerInput,
  TrueFalseInput,
  WordSearchInput,
} from '@nataskium/shared/schemas'
import type { RawActivityRow } from '../../shared/application'

export type PlaySwitchContext = {
  template?: ActivityKind
  requesterTeacherId?: string
}

export type PlayActivityRepository = {
  findAnyByShareToken(token: string): Promise<RawActivityRow | null>
}

// Только то, что нужно игре ученика. Фича не знает о репозитории викторин: связывание в app.ts
export type PlayableQuiz = Pick<QuizInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'questions'> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayQuizSource = {
  // Удалённые викторины не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableQuiz | null>
}

export type PlayableMatching = Pick<MatchingInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'pairs'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayMatchingSource = {
  // Только type = matching; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableMatching | null>
}

export type PlayableTrueFalse = Pick<TrueFalseInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'items'> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayTrueFalseSource = {
  // Только type = truefalse; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableTrueFalse | null>
}

export type PlayableFillBlanks = Pick<FillBlanksInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'segments' | 'blanks'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayFillBlanksSource = {
  // Только type = fillblanks; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableFillBlanks | null>
}

export type PlayableGroupSort = Pick<GroupSortInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'groups'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayGroupSortSource = {
  // Только type = groupsort; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableGroupSort | null>
}

export type PlayableAnagram = Pick<AnagramInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'items'> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayAnagramSource = {
  // Только type = anagram; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableAnagram | null>
}

export type PlayableFlipPairs = Pick<FlipPairsInput, 'title' | 'timer' | 'introTheme' | 'cards'> & {
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayFlipPairsSource = {
  // Только type = flippairs; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableFlipPairs | null>
}

export type PlayablePuzzle = Pick<PuzzleInput, 'title' | 'timer' | 'introTheme' | 'content'> & {
  updatedAt: Date
  version?: string
}

export type PlayPuzzleSource = {
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayablePuzzle | null>
}

export type PlayableCrossword = Pick<CrosswordInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'content'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayCrosswordSource = {
  // Только type = crossword; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableCrossword | null>
}

export type PlayableWordSearch = Pick<WordSearchInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'content'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayWordSearchSource = {
  // Только type = wordsearch; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableWordSearch | null>
}

export type PlayableRankOrder = Pick<
  RankOrderInput,
  'title' | 'showAnswers' | 'timer' | 'introTheme' | 'prompt' | 'startLabel' | 'endLabel' | 'items'
> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayRankOrderSource = {
  // Только type = rankorder; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableRankOrder | null>
}

export type PlayableShortAnswer = Pick<
  ShortAnswerInput,
  'title' | 'showAnswers' | 'timer' | 'introTheme' | 'questions'
> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayShortAnswerSource = {
  // Только type = shortanswer; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableShortAnswer | null>
}

export type PlayableMissingLetters = Pick<
  MissingLettersInput,
  'title' | 'showAnswers' | 'timer' | 'introTheme' | 'content'
> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayMissingLettersSource = {
  // Только type = missingletters; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableMissingLetters | null>
}

export type PlayableCombo = Pick<
  ComboInput,
  'title' | 'showAnswers' | 'timer' | 'introTheme' | 'blocks'
> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
  version?: string
  isSwitched?: boolean
}

export type PlayComboSource = {
  // Только type = combo; удалённые не находятся
  findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableCombo | null>
}

export type PlayStatsRecorder = (input: {
  quizId: string
  type: ActivityKind
  content: unknown
  percent: number
  itemCorrect: readonly boolean[]
}) => Promise<void>

// Порядок слов для ученика; в app.ts — secureShuffle, в тестах — детерминированный
export type PlayShuffle = <T>(items: readonly T[]) => T[]

// Адрес картинки по id; null — хранилище не настроено. Связывание с хранилищем — в app.ts
export type PlayImageUrl = (imageId: string) => string | null

export type PlayJoinCodeSource = {
  // По всем типам заданий; удалённые не находятся
  findShareTokenByJoinCode(joinCode: string): Promise<string | null>
}
