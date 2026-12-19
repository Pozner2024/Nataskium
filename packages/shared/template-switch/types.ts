import type {
  ActivityKind,
  AnagramInput,
  AnagramItem,
  ComboBlock,
  CompatibleTemplateInfo,
  CrosswordContent,
  CrosswordInput,
  CustomGradingScale,
  FillBlanksContent,
  FillBlanksInput,
  FlipPairsCard,
  FlipPairsInput,
  GroupSortGroup,
  GroupSortInput,
  IntroThemeKey,
  MatchingInput,
  MatchingPair,
  MissingLettersContent,
  MissingLettersInput,
  PuzzleContent,
  QuizInput,
  QuizQuestion,
  QuizTimer,
  RankOrderContent,
  ShortAnswerInput,
  ShortAnswerQuestion,
  TrueFalseInput,
  TrueFalseItem,
  WordSearchContent,
  WordSearchInput,
} from '../schemas'
import type { GradingScaleValue } from '../grading'

export type ActivityBaseSettings = {
  title: string
  showAnswers: boolean
  shuffleQuestions: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale: CustomGradingScale | null
  group: string
  timer: QuizTimer
  introTheme: IntroThemeKey
}

export type ParsedActivity =
  | { type: 'quiz'; settings: ActivityBaseSettings; questions: QuizQuestion[] }
  | { type: 'matching'; settings: ActivityBaseSettings; pairs: MatchingPair[] }
  | { type: 'truefalse'; settings: ActivityBaseSettings; items: TrueFalseItem[] }
  | { type: 'fillblanks'; settings: ActivityBaseSettings; content: FillBlanksContent }
  | { type: 'groupsort'; settings: ActivityBaseSettings; groups: GroupSortGroup[] }
  | { type: 'anagram'; settings: ActivityBaseSettings; items: AnagramItem[] }
  | { type: 'flippairs'; settings: ActivityBaseSettings; cards: FlipPairsCard[] }
  | { type: 'crossword'; settings: ActivityBaseSettings; content: CrosswordContent }
  | { type: 'wordsearch'; settings: ActivityBaseSettings; content: WordSearchContent }
  | { type: 'rankorder'; settings: ActivityBaseSettings; content: RankOrderContent }
  | { type: 'shortanswer'; settings: ActivityBaseSettings; questions: ShortAnswerQuestion[] }
  | { type: 'missingletters'; settings: ActivityBaseSettings; content: MissingLettersContent }
  | { type: 'puzzle'; settings: ActivityBaseSettings; content: PuzzleContent }
  | { type: 'combo'; settings: ActivityBaseSettings; blocks: ComboBlock[] }

export type TermEntry = {
  term: string
  clue: string
  altTerms: string[]
  imageId: string | null
}

export type ConvertedActivity =
  | { type: 'quiz'; input: QuizInput; keptCount: number; totalCount: number }
  | { type: 'matching'; input: MatchingInput; keptCount: number; totalCount: number }
  | { type: 'truefalse'; input: TrueFalseInput; keptCount: number; totalCount: number }
  | { type: 'fillblanks'; input: FillBlanksInput; keptCount: number; totalCount: number }
  | { type: 'groupsort'; input: GroupSortInput; keptCount: number; totalCount: number }
  | { type: 'anagram'; input: AnagramInput; keptCount: number; totalCount: number }
  | { type: 'flippairs'; input: FlipPairsInput; keptCount: number; totalCount: number }
  | { type: 'crossword'; input: CrosswordInput; keptCount: number; totalCount: number }
  | { type: 'wordsearch'; input: WordSearchInput; keptCount: number; totalCount: number }
  | { type: 'shortanswer'; input: ShortAnswerInput; keptCount: number; totalCount: number }
  | { type: 'missingletters'; input: MissingLettersInput; keptCount: number; totalCount: number }

export type CompatibleTemplatesResult = {
  compatibleTemplates: ActivityKind[]
  details: CompatibleTemplateInfo[]
}
