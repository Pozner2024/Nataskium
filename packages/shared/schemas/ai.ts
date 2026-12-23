import { z } from './zod'
import {
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  FLIP_PAIRS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  MATCHING_ACTIVITY,
  MISSING_LETTERS_ACTIVITY,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  type ActivityKind,
} from './activity'
import { MAX_ANAGRAM_ITEMS, MIN_ANAGRAM_ITEMS, anagramItemsSchema } from './anagram'
import { localeSchema } from './auth'
import {
  COMBO_BLOCK_KINDS,
  MAX_COMBO_BLOCKS,
  MIN_COMBO_BLOCKS,
  comboBlockKindSchema,
  comboBlockSchema,
} from './combo'
import { MAX_CROSSWORD_WORDS, MIN_CROSSWORD_WORDS, crosswordDraftItemsSchema } from './crossword'
import { MAX_FILL_BLANKS, MIN_FILL_BLANKS, fillBlanksContentSchema } from './fillBlanks'
import { MAX_FLIP_PAIRS, MIN_FLIP_PAIRS, flipPairsCardsSchema } from './flipPairs'
import { MAX_GROUP_SORT_TOTAL_ITEMS, MIN_GROUP_SORT_TOTAL_ITEMS, groupSortGroupsSchema } from './groupSort'
import { MAX_MATCHING_PAIRS, MIN_MATCHING_PAIRS, matchingPairSchema } from './matching'
import {
  MIN_QUESTIONS,
  OPTION_TEXT_MAX_LENGTH,
  QUESTION_TEXT_MAX_LENGTH,
  QUIZ_TITLE_MAX_LENGTH,
  optionsSchema,
  requiredText,
} from './quiz'
import { MAX_TRUE_FALSE_ITEMS, MIN_TRUE_FALSE_ITEMS, trueFalseItemSchema } from './trueFalse'
import { MAX_WORD_SEARCH_WORDS, MIN_WORD_SEARCH_WORDS, wordSearchDraftWordsSchema } from './wordSearch'
import {
  MAX_RANK_ORDER_ITEMS,
  MIN_RANK_ORDER_ITEMS,
  rankOrderItemsSchema,
  rankOrderLabelSchema,
  rankOrderPromptSchema,
} from './rankOrder'
import {
  MAX_SHORT_ANSWER_QUESTIONS,
  MIN_SHORT_ANSWER_QUESTIONS,
  shortAnswerQuestionSchema,
} from './shortAnswer'
import {
  MAX_MISSING_LETTERS_WORDS,
  MIN_MISSING_LETTERS_WORDS,
  missingLettersAnswerModeSchema,
  missingLettersContentSchema,
  missingLettersFormatSchema,
} from './missingLetters'

export const AI_PROMPT_MAX_LENGTH = 4000
export const AI_GENERATION_DEFAULT_BUDGET_MS = 60_000
export const AI_GENERATION_MAX_BUDGET_MS = 180_000
export const AI_CLIENT_NETWORK_MARGIN_MS = 5_000
export const AI_DEFAULT_ITEM_COUNT = 10
export const AI_QUIZ_MAX_QUESTIONS = 20
export const AI_TRUE_FALSE_MAX_ITEMS = Math.min(20, MAX_TRUE_FALSE_ITEMS)
export const AI_GROUP_SORT_MAX_ITEMS = Math.min(20, MAX_GROUP_SORT_TOTAL_ITEMS)
export const AI_SHORT_ANSWER_MAX_QUESTIONS = Math.min(10, MAX_SHORT_ANSWER_QUESTIONS)
export const AI_COMBO_MAX_BLOCKS = Math.min(12, MAX_COMBO_BLOCKS)

export const AI_AGE_RANGES = ['3-5', '6-8', '9-11', '12-14', '15-17', 'university', 'professional', 'other'] as const
export type AiAgeRange = (typeof AI_AGE_RANGES)[number]

export const AI_ITEM_COUNT_BOUNDS: Record<Exclude<ActivityKind, 'puzzle'>, { min: number; max: number }> = {
  quiz: { min: MIN_QUESTIONS, max: AI_QUIZ_MAX_QUESTIONS },
  matching: { min: MIN_MATCHING_PAIRS, max: MAX_MATCHING_PAIRS },
  truefalse: { min: MIN_TRUE_FALSE_ITEMS, max: AI_TRUE_FALSE_MAX_ITEMS },
  fillblanks: { min: MIN_FILL_BLANKS, max: MAX_FILL_BLANKS },
  groupsort: { min: MIN_GROUP_SORT_TOTAL_ITEMS, max: AI_GROUP_SORT_MAX_ITEMS },
  anagram: { min: MIN_ANAGRAM_ITEMS, max: MAX_ANAGRAM_ITEMS },
  flippairs: { min: MIN_FLIP_PAIRS, max: MAX_FLIP_PAIRS },
  crossword: { min: MIN_CROSSWORD_WORDS, max: MAX_CROSSWORD_WORDS },
  wordsearch: { min: MIN_WORD_SEARCH_WORDS, max: MAX_WORD_SEARCH_WORDS },
  rankorder: { min: MIN_RANK_ORDER_ITEMS, max: MAX_RANK_ORDER_ITEMS },
  shortanswer: { min: MIN_SHORT_ANSWER_QUESTIONS, max: AI_SHORT_ANSWER_MAX_QUESTIONS },
  missingletters: { min: MIN_MISSING_LETTERS_WORDS, max: MAX_MISSING_LETTERS_WORDS },
  combo: { min: MIN_COMBO_BLOCKS, max: AI_COMBO_MAX_BLOCKS },
}

const commonAiFields = {
  prompt: requiredText(AI_PROMPT_MAX_LENGTH, true),
  ageRange: z.enum(AI_AGE_RANGES),
  language: localeSchema,
}

const countField = (kind: keyof typeof AI_ITEM_COUNT_BOUNDS) => {
  const { min, max } = AI_ITEM_COUNT_BOUNDS[kind]
  return z.number().int().min(min).max(max)
}

export const aiGenerateInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal(QUIZ_ACTIVITY),
    ...commonAiFields,
    count: countField(QUIZ_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(MATCHING_ACTIVITY),
    ...commonAiFields,
    count: countField(MATCHING_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(TRUE_FALSE_ACTIVITY),
    ...commonAiFields,
    count: countField(TRUE_FALSE_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(FILL_BLANKS_ACTIVITY),
    ...commonAiFields,
    count: countField(FILL_BLANKS_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(GROUP_SORT_ACTIVITY),
    ...commonAiFields,
    count: countField(GROUP_SORT_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(ANAGRAM_ACTIVITY),
    ...commonAiFields,
    count: countField(ANAGRAM_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(FLIP_PAIRS_ACTIVITY),
    ...commonAiFields,
    count: countField(FLIP_PAIRS_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(CROSSWORD_ACTIVITY),
    ...commonAiFields,
    count: countField(CROSSWORD_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(WORD_SEARCH_ACTIVITY),
    ...commonAiFields,
    count: countField(WORD_SEARCH_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(RANK_ORDER_ACTIVITY),
    ...commonAiFields,
    count: countField(RANK_ORDER_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(SHORT_ANSWER_ACTIVITY),
    ...commonAiFields,
    count: countField(SHORT_ANSWER_ACTIVITY),
  }),
  z.strictObject({
    kind: z.literal(MISSING_LETTERS_ACTIVITY),
    ...commonAiFields,
    count: countField(MISSING_LETTERS_ACTIVITY),
    format: missingLettersFormatSchema.default('words'),
    answerMode: missingLettersAnswerModeSchema.default('choices'),
  }),
  z.strictObject({
    kind: z.literal(COMBO_ACTIVITY),
    ...commonAiFields,
    count: countField(COMBO_ACTIVITY),
    blockKinds: z
      .array(comboBlockKindSchema)
      .min(1)
      .max(COMBO_BLOCK_KINDS.length)
      .refine((kinds) => new Set(kinds).size === kinds.length, 'Duplicate block kinds'),
  }),
])

const aiQuizOptionSchema = z.object({
  text: requiredText(OPTION_TEXT_MAX_LENGTH),
  isCorrect: z.boolean(),
  imageId: z.literal(null).default(null),
})

export const aiQuizQuestionSchema = z
  .object({
    text: requiredText(QUESTION_TEXT_MAX_LENGTH, true),
    imageId: z.literal(null).default(null),
    options: optionsSchema(aiQuizOptionSchema),
  })
  .superRefine((question, ctx) => {
    const correctCount = question.options.filter((option) => option.isCorrect).length
    if (correctCount === 0) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'At least one option must be correct' })
    }
    if (correctCount === question.options.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'At least one option must be incorrect' })
    }
  })

export const aiQuizResponseSchema = z.object({
  kind: z.literal(QUIZ_ACTIVITY),
  title: requiredText(QUIZ_TITLE_MAX_LENGTH),
  questions: z.array(aiQuizQuestionSchema).min(MIN_QUESTIONS).max(AI_QUIZ_MAX_QUESTIONS),
})

export const aiGenerateResponseSchema = z.discriminatedUnion('kind', [
  aiQuizResponseSchema,
  z.object({
    kind: z.literal(MATCHING_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    pairs: z.array(matchingPairSchema).min(MIN_MATCHING_PAIRS).max(MAX_MATCHING_PAIRS),
  }),
  z.object({
    kind: z.literal(TRUE_FALSE_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    items: z.array(trueFalseItemSchema).min(MIN_TRUE_FALSE_ITEMS).max(AI_TRUE_FALSE_MAX_ITEMS),
  }),
  z.object({
    kind: z.literal(FILL_BLANKS_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    content: fillBlanksContentSchema,
  }),
  z.object({
    kind: z.literal(GROUP_SORT_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    groups: groupSortGroupsSchema,
  }),
  z.object({
    kind: z.literal(ANAGRAM_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    items: anagramItemsSchema,
  }),
  z.object({
    kind: z.literal(FLIP_PAIRS_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    cards: flipPairsCardsSchema,
  }),
  z.object({
    kind: z.literal(CROSSWORD_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    items: crosswordDraftItemsSchema,
  }),
  z.object({
    kind: z.literal(WORD_SEARCH_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    words: wordSearchDraftWordsSchema,
  }),
  z.object({
    kind: z.literal(RANK_ORDER_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    prompt: rankOrderPromptSchema,
    startLabel: rankOrderLabelSchema,
    endLabel: rankOrderLabelSchema,
    items: rankOrderItemsSchema,
  }),
  z.object({
    kind: z.literal(SHORT_ANSWER_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    questions: z
      .array(shortAnswerQuestionSchema)
      .min(MIN_SHORT_ANSWER_QUESTIONS)
      .max(AI_SHORT_ANSWER_MAX_QUESTIONS),
  }),
  z.object({
    kind: z.literal(MISSING_LETTERS_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    content: missingLettersContentSchema,
  }),
  z.object({
    kind: z.literal(COMBO_ACTIVITY),
    title: requiredText(QUIZ_TITLE_MAX_LENGTH),
    blocks: z.array(comboBlockSchema).min(MIN_COMBO_BLOCKS).max(AI_COMBO_MAX_BLOCKS),
  }),
])

export type AiGenerateInput = z.infer<typeof aiGenerateInputSchema>
export type AiQuizQuestion = z.infer<typeof aiQuizQuestionSchema>
export type AiQuizResponse = z.infer<typeof aiQuizResponseSchema>
export type AiGenerateResponse = z.infer<typeof aiGenerateResponseSchema>
