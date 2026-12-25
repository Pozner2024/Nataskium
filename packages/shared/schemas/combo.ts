import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { ANAGRAM_WORD_MAX_LENGTH, anagramAnswerSchema, anagramItemSchema } from './anagram'
import {
  customGradingScaleResponseSchema,
  customGradingScaleSchema,
  gradingScaleValueSchema,
  refineCustomGradingScale,
} from './customGradingScale'
import { introThemeKeySchema } from './introTheme'
import {
  MAX_MISSING_LETTERS_GAPS_PER_WORD,
  MIN_MISSING_LETTERS_GAPS_PER_WORD,
  MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH,
  missingLettersAnswerModeSchema,
  missingLettersResponseWordItemSchema,
  missingLettersWordItemSchema,
  playMissingLettersWordItemSchema,
  validateGapsAgainstText,
} from './missingLetters'
import {
  MAX_OPTIONS,
  PLAY_VERSION_MAX_LENGTH,
  duplicateTextOptionIndexes,
  imageIdSchema,
  quizIdSchema,
  quizBaseSettingsSchema,
  quizQuestionSchema,
  quizTimerSchema,
  joinCodeSchema,
  shareTokenSchema,
} from './quiz'
import { quizResultSchema } from './quizResponses'
import {
  MAX_RANK_ORDER_ITEMS,
  MIN_RANK_ORDER_ITEMS,
  RANK_ORDER_ITEM_TEXT_MAX_LENGTH,
  playRankOrderItemSchema,
  rankOrderContentSchema,
  rankOrderResponseItemSchema,
} from './rankOrder'
import { SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH, shortAnswerQuestionSchema } from './shortAnswer'
import { trueFalseItemSchema } from './trueFalse'

// Дублируются в CHECK quizzes_combo_blocks_check
export const MIN_COMBO_BLOCKS = 2
export const MAX_COMBO_BLOCKS = 20

export const COMBO_BLOCK_KINDS = [
  'quiz',
  'truefalse',
  'shortanswer',
  'anagram',
  'missingletters',
  'rankorder',
] as const
export type ComboBlockKind = (typeof COMBO_BLOCK_KINDS)[number]
export const comboBlockKindSchema = z.enum(COMBO_BLOCK_KINDS)

export const comboBlockSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('quiz'), question: quizQuestionSchema }),
  z.strictObject({ kind: z.literal('truefalse'), item: trueFalseItemSchema }),
  z.strictObject({ kind: z.literal('shortanswer'), question: shortAnswerQuestionSchema }),
  z.strictObject({ kind: z.literal('anagram'), item: anagramItemSchema }),
  z.strictObject({
    kind: z.literal('missingletters'),
    answerMode: missingLettersAnswerModeSchema,
    item: missingLettersWordItemSchema,
  }).superRefine((block, ctx) => {
    validateGapsAgainstText(block.item.word, block.item.gaps, block.answerMode, ['item', 'gaps'], ctx)
  }),
  z.strictObject({ kind: z.literal('rankorder'), content: rankOrderContentSchema }),
])

export const comboBlocksSchema = z
  .array(comboBlockSchema)
  .min(MIN_COMBO_BLOCKS, `At least ${MIN_COMBO_BLOCKS} blocks are required`)
  .max(MAX_COMBO_BLOCKS, `At most ${MAX_COMBO_BLOCKS} blocks are allowed`)
  .superRefine((blocks, ctx) => {
    const seenImages = new Set<string>()
    const registerImage = (imageId: string | null, path: (string | number)[]) => {
      if (imageId === null) return
      if (seenImages.has(imageId)) {
        ctx.addIssue({ code: 'custom', path, message: 'Duplicate image' })
      }
      seenImages.add(imageId)
    }

    blocks.forEach((block, index) => {
      if (block.kind === 'quiz') {
        registerImage(block.question.imageId, [index, 'question', 'imageId'])
        block.question.options.forEach((option, optIndex) => {
          registerImage(option.imageId, [index, 'question', 'options', optIndex, 'imageId'])
        })
      } else if (block.kind === 'shortanswer') {
        registerImage(block.question.imageId, [index, 'question', 'imageId'])
      } else if (block.kind === 'missingletters') {
        registerImage(block.item.imageId, [index, 'item', 'imageId'])
      } else if (block.kind === 'rankorder') {
        block.content.items.forEach((item, itemIndex) => {
          registerImage(item.imageId, [index, 'content', 'items', itemIndex, 'imageId'])
        })
      }
    })
  })

const comboBaseSettingsSchema = quizBaseSettingsSchema.pick({
  title: true,
  showAnswers: true,
  group: true,
  hiddenFromLibrary: true,
  timer: true,
  introTheme: true,
})

export const comboInputSchema = comboBaseSettingsSchema
  .extend({
    shuffleQuestions: z.boolean().default(false),
    gradingScale: gradingScaleValueSchema.nullable().default(null),
    customGradingScale: customGradingScaleSchema.nullable().default(null),
    blocks: comboBlocksSchema,
  })
  .strict()
  .superRefine(refineCustomGradingScale)

export const comboWriteInputSchema = comboInputSchema.superRefine(({ blocks }, ctx) => {
  blocks.forEach((block, blockIndex) => {
    if (block.kind !== 'quiz') return
    for (const optionIndex of duplicateTextOptionIndexes(block.question.options)) {
      ctx.addIssue({
        code: 'custom',
        path: ['blocks', blockIndex, 'question', 'options', optionIndex, 'text'],
        message: 'Duplicate text option',
      })
    }
  })
})

const imageUrlSchema = z.url({ protocol: /^https?$/ }).nullable()

export const comboResponseBlockSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('quiz'),
    question: z.object({
      text: z.string(),
      imageId: imageIdSchema.nullable(),
      imageUrl: imageUrlSchema,
      options: z.array(
        z.object({
          text: z.string(),
          isCorrect: z.boolean(),
          imageId: imageIdSchema.nullable(),
          imageUrl: imageUrlSchema,
        }),
      ),
    }),
  }),
  z.object({
    kind: z.literal('truefalse'),
    item: z.object({ statement: z.string(), answer: z.boolean() }),
  }),
  z.object({
    kind: z.literal('shortanswer'),
    question: z.object({
      text: z.string(),
      imageId: imageIdSchema.nullable(),
      imageUrl: imageUrlSchema,
      answers: z.array(z.string()),
    }),
  }),
  z.object({
    kind: z.literal('anagram'),
    item: z.object({ word: z.string(), hint: z.string() }),
  }),
  z.object({
    kind: z.literal('missingletters'),
    answerMode: missingLettersAnswerModeSchema,
    item: missingLettersResponseWordItemSchema,
  }),
  z.object({
    kind: z.literal('rankorder'),
    content: z.object({
      prompt: z.string(),
      startLabel: z.string(),
      endLabel: z.string(),
      items: z.array(rankOrderResponseItemSchema).max(MAX_RANK_ORDER_ITEMS),
    }),
  }),
])

export const comboResponseSchema = comboBaseSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  shuffleQuestions: z.boolean().optional(),
  gradingScale: gradingScaleValueSchema.nullable(),
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  blocks: z.array(comboResponseBlockSchema).max(MAX_COMBO_BLOCKS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Публичные блоки для страницы задания: строго без правильных ответов и без imageId
export const playComboBlockSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('quiz'),
    text: z.string(),
    imageUrl: imageUrlSchema,
    options: z.array(z.strictObject({ text: z.string(), imageUrl: imageUrlSchema })).max(MAX_OPTIONS),
    selectCount: z.number().int().min(1).max(MAX_OPTIONS - 1),
  }),
  z.strictObject({
    kind: z.literal('truefalse'),
    statement: z.string(),
  }),
  z.strictObject({
    kind: z.literal('shortanswer'),
    text: z.string(),
    imageUrl: imageUrlSchema,
  }),
  z.strictObject({
    kind: z.literal('anagram'),
    letters: z.array(z.string().min(1).max(4)).max(ANAGRAM_WORD_MAX_LENGTH),
    hint: z.string(),
    targetLetters: z.array(z.string().min(1).max(4)).max(ANAGRAM_WORD_MAX_LENGTH).optional(),
  }),
  z.strictObject({
    kind: z.literal('missingletters'),
    answerMode: missingLettersAnswerModeSchema,
    segments: playMissingLettersWordItemSchema.shape.segments,
    hint: z.string(),
    imageUrl: imageUrlSchema,
    choices: playMissingLettersWordItemSchema.shape.choices,
  }),
  z.strictObject({
    kind: z.literal('rankorder'),
    prompt: z.string(),
    startLabel: z.string(),
    endLabel: z.string(),
    items: z.array(playRankOrderItemSchema).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
  }),
])

export const playComboResponseSchema = z
  .object({
    type: z.literal('combo'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    shuffleQuestions: z.boolean().optional(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    blocks: z.array(playComboBlockSchema).min(MIN_COMBO_BLOCKS).max(MAX_COMBO_BLOCKS),
  })
  .strict()

export const playComboAnswerSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('quiz'),
    selected: z
      .array(z.number().int().min(0).max(MAX_OPTIONS - 1))
      .max(MAX_OPTIONS)
      .refine((indexes) => new Set(indexes).size === indexes.length, 'Indexes must be unique'),
  }),
  z.strictObject({
    kind: z.literal('truefalse'),
    answer: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('shortanswer'),
    answer: z.string().trim().min(1).max(SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH),
  }),
  z.strictObject({
    kind: z.literal('anagram'),
    word: z.string().trim().pipe(anagramAnswerSchema),
  }),
  z.strictObject({
    kind: z.literal('missingletters'),
    answers: z
      .array(z.string().max(MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH).nullable())
      .min(MIN_MISSING_LETTERS_GAPS_PER_WORD)
      .max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
  }),
  z.strictObject({
    kind: z.literal('rankorder'),
    order: z
      .array(z.string().trim().min(1).max(RANK_ORDER_ITEM_TEXT_MAX_LENGTH))
      .min(MIN_RANK_ORDER_ITEMS)
      .max(MAX_RANK_ORDER_ITEMS),
  }),
])

export const playComboCheckInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  blockIndex: z.number().int().min(0).max(MAX_COMBO_BLOCKS - 1),
  answer: playComboAnswerSchema,
})

export const playComboCheckResponseSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('quiz'), correct: z.array(z.number().int().min(0).max(MAX_OPTIONS - 1)) }),
  z.strictObject({ kind: z.literal('truefalse'), correct: z.boolean() }),
  z.strictObject({ kind: z.literal('shortanswer'), correct: z.boolean(), correctAnswer: z.string() }),
  z.strictObject({ kind: z.literal('anagram'), correct: z.boolean(), rightWord: z.string() }),
  z.strictObject({
    kind: z.literal('missingletters'),
    results: z.array(z.boolean()).min(MIN_MISSING_LETTERS_GAPS_PER_WORD).max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
    correctAnswers: z.array(z.string()).min(MIN_MISSING_LETTERS_GAPS_PER_WORD).max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
  }),
  z.strictObject({
    kind: z.literal('rankorder'),
    correctPositions: z.array(z.boolean()).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
    correctOrder: z.array(z.string()).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
  }),
])

export const playComboFinishInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  answers: z.array(playComboAnswerSchema.nullable()).max(MAX_COMBO_BLOCKS),
})

export const playComboReviewItemSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('quiz'),
    correct: z.boolean(),
    partial: z.boolean(),
    correctOptions: z.array(z.number().int().min(0).max(MAX_OPTIONS - 1)),
  }),
  z.strictObject({ kind: z.literal('truefalse'), correct: z.boolean(), rightAnswer: z.boolean() }),
  z.strictObject({ kind: z.literal('shortanswer'), correct: z.boolean(), correctAnswer: z.string() }),
  z.strictObject({ kind: z.literal('anagram'), correct: z.boolean(), rightWord: z.string() }),
  z.strictObject({
    kind: z.literal('missingletters'),
    correct: z.boolean(),
    results: z.array(z.boolean()).max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
    correctAnswers: z.array(z.string()).max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
  }),
  z.strictObject({
    kind: z.literal('rankorder'),
    correct: z.boolean(),
    correctPositions: z.array(z.boolean()).max(MAX_RANK_ORDER_ITEMS),
    correctOrder: z.array(z.string()).max(MAX_RANK_ORDER_ITEMS),
  }),
])

export const playComboFinishResponseSchema = z.strictObject({
  result: quizResultSchema,
  review: z.array(playComboReviewItemSchema).max(MAX_COMBO_BLOCKS).optional(),
})

export type ComboBlock = z.infer<typeof comboBlockSchema>
export type ComboResponseBlock = z.infer<typeof comboResponseBlockSchema>
export type ComboInput = z.infer<typeof comboInputSchema>
export type ComboResponse = z.infer<typeof comboResponseSchema>
export type PlayComboBlock = z.infer<typeof playComboBlockSchema>
export type PlayComboResponse = z.infer<typeof playComboResponseSchema>
export type PlayComboAnswer = z.infer<typeof playComboAnswerSchema>
export type PlayComboCheckInput = z.infer<typeof playComboCheckInputSchema>
export type PlayComboCheckResponse = z.infer<typeof playComboCheckResponseSchema>
export type PlayComboFinishInput = z.infer<typeof playComboFinishInputSchema>
export type PlayComboReviewItem = z.infer<typeof playComboReviewItemSchema>
export type PlayComboFinishResponse = z.infer<typeof playComboFinishResponseSchema>
