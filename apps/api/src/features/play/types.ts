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
  QuizInput,
  RankOrderInput,
  ShortAnswerInput,
  TrueFalseInput,
  WordSearchInput,
} from '@nataskium/shared/schemas'

// Только то, что нужно игре ученика. Фича не знает о репозитории викторин: связывание в app.ts
export type PlayableQuiz = Pick<QuizInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'questions'> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayQuizSource = {
  // Удалённые викторины не находятся
  findByShareToken(token: string): Promise<PlayableQuiz | null>
}

export type PlayableMatching = Pick<MatchingInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'pairs'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayMatchingSource = {
  // Только type = matching; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableMatching | null>
}

export type PlayableTrueFalse = Pick<TrueFalseInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'items'> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayTrueFalseSource = {
  // Только type = truefalse; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableTrueFalse | null>
}

export type PlayableFillBlanks = Pick<FillBlanksInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'segments' | 'blanks'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayFillBlanksSource = {
  // Только type = fillblanks; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableFillBlanks | null>
}

export type PlayableGroupSort = Pick<GroupSortInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'groups'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayGroupSortSource = {
  // Только type = groupsort; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableGroupSort | null>
}

export type PlayableAnagram = Pick<AnagramInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'items'> & {
  id?: string
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayAnagramSource = {
  // Только type = anagram; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableAnagram | null>
}

export type PlayableFlipPairs = Pick<FlipPairsInput, 'title' | 'timer' | 'introTheme' | 'cards'> & {
  updatedAt: Date
}

export type PlayFlipPairsSource = {
  // Только type = flippairs; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableFlipPairs | null>
}

export type PlayableCrossword = Pick<CrosswordInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'content'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayCrosswordSource = {
  // Только type = crossword; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableCrossword | null>
}

export type PlayableWordSearch = Pick<WordSearchInput, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'content'> & {
  id?: string
  gradingScale: GradingScaleValue | null
  customGradingScale?: readonly GradeThreshold[] | null
  updatedAt: Date
}

export type PlayWordSearchSource = {
  // Только type = wordsearch; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableWordSearch | null>
}

export type PlayableRankOrder = Pick<
  RankOrderInput,
  'title' | 'timer' | 'introTheme' | 'prompt' | 'startLabel' | 'endLabel' | 'items'
> & {
  updatedAt: Date
}

export type PlayRankOrderSource = {
  // Только type = rankorder; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableRankOrder | null>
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
}

export type PlayShortAnswerSource = {
  // Только type = shortanswer; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableShortAnswer | null>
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
}

export type PlayMissingLettersSource = {
  // Только type = missingletters; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableMissingLetters | null>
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
}

export type PlayComboSource = {
  // Только type = combo; удалённые не находятся
  findByShareToken(token: string): Promise<PlayableCombo | null>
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
