import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import {
  CROSSWORD_DIRECTIONS,
  MAX_CROSSWORD_GRID_SIZE,
  crosswordKey,
  splitCrosswordCells,
  validateCrosswordLayout,
} from '../crossword'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { introThemeKeySchema } from './introTheme'
import {
  PLAY_VERSION_MAX_LENGTH,
  quizIdSchema,
  quizBaseSettingsSchema,
  quizTimerSchema,
  requiredText,
  joinCodeSchema,
  shareTokenSchema,
} from './quiz'
import { quizResultSchema } from './quizResponses'
import { hasNoUnsafeChars } from './textChars'
import { rawTextLimit } from './rawTextLimit'

// Дублируются в CHECK quizzes_crossword_questions_check
export const MIN_CROSSWORD_WORDS = 3
export const MAX_CROSSWORD_WORDS = 15
export const CROSSWORD_WORD_MIN_LENGTH = 2
export const CROSSWORD_WORD_MAX_LENGTH = 20
export const CROSSWORD_CLUE_MAX_LENGTH = 200

const LETTERS_ONLY_RE = /^\p{L}+$/u
const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'

export const crosswordWordTextSchema = z
  .string()
  .trim()
  .max(...rawTextLimit(CROSSWORD_WORD_MAX_LENGTH, `Word must be between ${CROSSWORD_WORD_MIN_LENGTH} and ${CROSSWORD_WORD_MAX_LENGTH} letters`))
  .transform((value) => value.normalize('NFC'))
  .refine((text) => text.length > 0, 'Word is required')
  .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
  .refine((text) => LETTERS_ONLY_RE.test(text), 'Word must contain only letters')
  .refine((text) => {
    const len = splitCrosswordCells(text).length
    return len >= CROSSWORD_WORD_MIN_LENGTH && len <= CROSSWORD_WORD_MAX_LENGTH
  }, `Word must be between ${CROSSWORD_WORD_MIN_LENGTH} and ${CROSSWORD_WORD_MAX_LENGTH} letters`)

export const crosswordClueSchema = requiredText(CROSSWORD_CLUE_MAX_LENGTH)

export const crosswordDraftItemSchema = z.strictObject({
  word: crosswordWordTextSchema,
  clue: crosswordClueSchema,
})

export const crosswordDraftItemsSchema = z
  .array(crosswordDraftItemSchema)
  .min(MIN_CROSSWORD_WORDS, `At least ${MIN_CROSSWORD_WORDS} words are required`)
  .max(MAX_CROSSWORD_WORDS, `At most ${MAX_CROSSWORD_WORDS} words are allowed`)
  .superRefine((items, ctx) => {
    const seen = new Set<string>()
    items.forEach((item, index) => {
      const key = crosswordKey(item.word)
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: [index, 'word'], message: 'Duplicate word' })
      }
      seen.add(key)
    })
  })

export const crosswordPlacedWordSchema = z.strictObject({
  word: crosswordWordTextSchema,
  clue: crosswordClueSchema,
  row: z.number().int().min(0).max(MAX_CROSSWORD_GRID_SIZE - 1),
  col: z.number().int().min(0).max(MAX_CROSSWORD_GRID_SIZE - 1),
  direction: z.enum(CROSSWORD_DIRECTIONS),
})

export const crosswordContentSchema = z
  .strictObject({
    width: z.number().int().min(2).max(MAX_CROSSWORD_GRID_SIZE),
    height: z.number().int().min(2).max(MAX_CROSSWORD_GRID_SIZE),
    words: z
      .array(crosswordPlacedWordSchema)
      .min(MIN_CROSSWORD_WORDS, `At least ${MIN_CROSSWORD_WORDS} words are required`)
      .max(MAX_CROSSWORD_WORDS, `At most ${MAX_CROSSWORD_WORDS} words are allowed`),
  })
  .superRefine((content, ctx) => {
    const seen = new Set<string>()
    content.words.forEach((item, index) => {
      const key = crosswordKey(item.word)
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['words', index, 'word'], message: 'Duplicate word' })
      }
      seen.add(key)
    })

    const layoutError = validateCrosswordLayout(content)
    if (layoutError !== null) {
      ctx.addIssue({ code: 'custom', path: ['words'], message: layoutError })
    }
  })

const crosswordBaseSettingsSchema = quizBaseSettingsSchema

export const crosswordInputSchema = crosswordBaseSettingsSchema
  .extend({
    content: crosswordContentSchema,
  })
  .strict()
  .superRefine(refineCustomGradingScale)

export const crosswordResponseSchema = crosswordBaseSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  content: crosswordContentSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Публичная схема для ученика: без букв и слов!
export const playCrosswordWordSchema = z.strictObject({
  number: z.number().int().min(1).max(MAX_CROSSWORD_WORDS),
  direction: z.enum(CROSSWORD_DIRECTIONS),
  row: z.number().int().min(0).max(MAX_CROSSWORD_GRID_SIZE - 1),
  col: z.number().int().min(0).max(MAX_CROSSWORD_GRID_SIZE - 1),
  length: z.number().int().min(CROSSWORD_WORD_MIN_LENGTH).max(CROSSWORD_WORD_MAX_LENGTH),
  clue: z.string(),
})

export const playCrosswordResponseSchema = z
  .object({
    type: z.literal('crossword'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    width: z.number().int().min(2).max(MAX_CROSSWORD_GRID_SIZE),
    height: z.number().int().min(2).max(MAX_CROSSWORD_GRID_SIZE),
    words: z.array(playCrosswordWordSchema).min(MIN_CROSSWORD_WORDS).max(MAX_CROSSWORD_WORDS),
  })
  .strict()

export const playCrosswordCheckInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  wordIndex: z.number().int().min(0).max(MAX_CROSSWORD_WORDS - 1),
  answer: z.string().trim().min(1).max(CROSSWORD_WORD_MAX_LENGTH),
})

export const playCrosswordCheckResponseSchema = z.strictObject({
  correct: z.boolean(),
})

export const playCrosswordFinishInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  answers: z
    .array(z.string().trim().min(1).max(CROSSWORD_WORD_MAX_LENGTH).nullable())
    .min(MIN_CROSSWORD_WORDS)
    .max(MAX_CROSSWORD_WORDS),
})

export const playCrosswordFinishResponseSchema = z.strictObject({
  result: quizResultSchema,
  review: z
    .array(
      z.strictObject({
        correct: z.boolean(),
        word: z.string(),
      }),
    )
    .optional(),
})

export type CrosswordDraftItems = z.infer<typeof crosswordDraftItemsSchema>
export type CrosswordContent = z.infer<typeof crosswordContentSchema>
export type CrosswordInput = z.infer<typeof crosswordInputSchema>
export type CrosswordResponse = z.infer<typeof crosswordResponseSchema>
export type PlayCrosswordWord = z.infer<typeof playCrosswordWordSchema>
export type PlayCrosswordResponse = z.infer<typeof playCrosswordResponseSchema>
export type PlayCrosswordCheckInput = z.infer<typeof playCrosswordCheckInputSchema>
export type PlayCrosswordCheckResponse = z.infer<typeof playCrosswordCheckResponseSchema>
export type PlayCrosswordFinishInput = z.infer<typeof playCrosswordFinishInputSchema>
export type PlayCrosswordFinishResponse = z.infer<typeof playCrosswordFinishResponseSchema>
