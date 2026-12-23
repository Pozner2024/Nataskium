import { z } from './zod'

// Типы заданий в колонке quizzes.type; дублируются в CHECK quizzes_type_check
export const ACTIVITY_KINDS = ['quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'missingletters', 'puzzle', 'combo'] as const

type ActivityKindLiteral = (typeof ACTIVITY_KINDS)[number]

// Значения колонки quizzes.type для фильтров в репозиториях
export const QUIZ_ACTIVITY = 'quiz' satisfies ActivityKindLiteral
export const MATCHING_ACTIVITY = 'matching' satisfies ActivityKindLiteral
export const TRUE_FALSE_ACTIVITY = 'truefalse' satisfies ActivityKindLiteral
export const FILL_BLANKS_ACTIVITY = 'fillblanks' satisfies ActivityKindLiteral
export const GROUP_SORT_ACTIVITY = 'groupsort' satisfies ActivityKindLiteral
export const ANAGRAM_ACTIVITY = 'anagram' satisfies ActivityKindLiteral
export const FLIP_PAIRS_ACTIVITY = 'flippairs' satisfies ActivityKindLiteral
export const CROSSWORD_ACTIVITY = 'crossword' satisfies ActivityKindLiteral
export const WORD_SEARCH_ACTIVITY = 'wordsearch' satisfies ActivityKindLiteral
export const RANK_ORDER_ACTIVITY = 'rankorder' satisfies ActivityKindLiteral
export const SHORT_ANSWER_ACTIVITY = 'shortanswer' satisfies ActivityKindLiteral
export const MISSING_LETTERS_ACTIVITY = 'missingletters' satisfies ActivityKindLiteral
export const PUZZLE_ACTIVITY = 'puzzle' satisfies ActivityKindLiteral
export const COMBO_ACTIVITY = 'combo' satisfies ActivityKindLiteral

export const activityKindSchema = z.enum(ACTIVITY_KINDS)

export type ActivityKind = z.infer<typeof activityKindSchema>
