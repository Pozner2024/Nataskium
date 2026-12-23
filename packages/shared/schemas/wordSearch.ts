import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import {
  MAX_WORD_SEARCH_GRID_SIZE,
  MIN_WORD_SEARCH_GRID_SIZE,
  WORD_SEARCH_DIRECTIONS,
  splitWordSearchCells,
  validateWordSearchContent,
  wordSearchKey,
} from '../word-search'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { introThemeKeySchema } from './introTheme'
import {
  PLAY_VERSION_MAX_LENGTH,
  quizIdSchema,
  quizBaseSettingsSchema,
  quizTimerSchema,
  joinCodeSchema,
  shareTokenSchema,
} from './quiz'
import { quizResultSchema } from './quizResponses'
import { hasNoUnsafeChars } from './textChars'
import { rawTextLimit } from './rawTextLimit'

// Дублируются в CHECK quizzes_wordsearch_questions_check
export const MIN_WORD_SEARCH_WORDS = 3
export const MAX_WORD_SEARCH_WORDS = 12
export const WORD_SEARCH_WORD_MIN_LENGTH = 3
export const WORD_SEARCH_WORD_MAX_LENGTH = 12

const LETTERS_ONLY_RE = /^\p{L}+$/u
const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'

export const wordSearchWordTextSchema = z
  .string()
  .trim()
  .max(...rawTextLimit(WORD_SEARCH_WORD_MAX_LENGTH, `Word must be between ${WORD_SEARCH_WORD_MIN_LENGTH} and ${WORD_SEARCH_WORD_MAX_LENGTH} letters`))
  .transform((value) => value.normalize('NFC'))
  .refine((text) => text.length > 0, 'Word is required')
  .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
  .refine((text) => LETTERS_ONLY_RE.test(text), 'Word must contain only letters')
  .refine((text) => {
    const len = splitWordSearchCells(text).length
    return len >= WORD_SEARCH_WORD_MIN_LENGTH && len <= WORD_SEARCH_WORD_MAX_LENGTH
  }, `Word must be between ${WORD_SEARCH_WORD_MIN_LENGTH} and ${WORD_SEARCH_WORD_MAX_LENGTH} letters`)

export const wordSearchDraftWordsSchema = z
  .array(wordSearchWordTextSchema)
  .min(MIN_WORD_SEARCH_WORDS, `At least ${MIN_WORD_SEARCH_WORDS} words are required`)
  .max(MAX_WORD_SEARCH_WORDS, `At most ${MAX_WORD_SEARCH_WORDS} words are allowed`)
  .superRefine((words, ctx) => {
    const seen = new Set<string>()
    words.forEach((word, index) => {
      const key = wordSearchKey(word)
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: [index], message: 'Duplicate word' })
      }
      seen.add(key)
    })
  })

export const wordSearchPlacedWordSchema = z.strictObject({
  word: wordSearchWordTextSchema,
  row: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
  col: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
  direction: z.enum(WORD_SEARCH_DIRECTIONS),
})

const wordSearchGridCellSchema = z
  .string()
  .min(1)
  .max(4, { abort: true })
  .refine((cell) => cell === cell.trim(), 'Grid cell must not contain spaces')
  .refine((cell) => hasNoUnsafeChars(cell), INVALID_CHARS_MESSAGE)
  .refine((cell) => LETTERS_ONLY_RE.test(cell), 'Grid cell must contain only letters')

const wordSearchGridSchema = z
  .array(
    z
      .array(wordSearchGridCellSchema)
      .min(MIN_WORD_SEARCH_GRID_SIZE)
      .max(MAX_WORD_SEARCH_GRID_SIZE),
  )
  .min(MIN_WORD_SEARCH_GRID_SIZE)
  .max(MAX_WORD_SEARCH_GRID_SIZE)

export const wordSearchContentSchema = z
  .strictObject({
    width: z.number().int().min(MIN_WORD_SEARCH_GRID_SIZE).max(MAX_WORD_SEARCH_GRID_SIZE),
    height: z.number().int().min(MIN_WORD_SEARCH_GRID_SIZE).max(MAX_WORD_SEARCH_GRID_SIZE),
    allowDiagonals: z.boolean(),
    grid: wordSearchGridSchema,
    words: z
      .array(wordSearchPlacedWordSchema)
      .min(MIN_WORD_SEARCH_WORDS, `At least ${MIN_WORD_SEARCH_WORDS} words are required`)
      .max(MAX_WORD_SEARCH_WORDS, `At most ${MAX_WORD_SEARCH_WORDS} words are allowed`),
  })
  .superRefine((content, ctx) => {
    const seen = new Set<string>()
    content.words.forEach((item, index) => {
      const key = wordSearchKey(item.word)
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['words', index, 'word'], message: 'Duplicate word' })
      }
      seen.add(key)
    })

    const layoutError = validateWordSearchContent(content)
    if (layoutError !== null) {
      ctx.addIssue({ code: 'custom', path: ['words'], message: layoutError })
    }
  })

const wordSearchBaseSettingsSchema = quizBaseSettingsSchema

export const wordSearchInputSchema = wordSearchBaseSettingsSchema
  .extend({
    content: wordSearchContentSchema,
  })
  .strict()
  .superRefine(refineCustomGradingScale)

export const wordSearchResponseSchema = wordSearchBaseSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  content: wordSearchContentSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Публичная схема для страницы задания: только сетка и количество слов, без координат!
export const playWordSearchResponseSchema = z
  .object({
    type: z.literal('wordsearch'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    width: z.number().int().min(MIN_WORD_SEARCH_GRID_SIZE).max(MAX_WORD_SEARCH_GRID_SIZE),
    height: z.number().int().min(MIN_WORD_SEARCH_GRID_SIZE).max(MAX_WORD_SEARCH_GRID_SIZE),
    allowDiagonals: z.boolean(),
    grid: wordSearchGridSchema,
    wordCount: z.number().int().min(MIN_WORD_SEARCH_WORDS).max(MAX_WORD_SEARCH_WORDS),
  })
  .strict()

export const playWordSearchSegmentSchema = z.strictObject({
  startRow: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
  startCol: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
  endRow: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
  endCol: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
})

export const playWordSearchCheckInputSchema = playWordSearchSegmentSchema.extend({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
})

export const playWordSearchCheckResponseSchema = z.strictObject({
  matched: z.boolean(),
  wordIndex: z.number().int().min(0).max(MAX_WORD_SEARCH_WORDS - 1).optional(),
  word: z.string().optional(),
})

export const playWordSearchFinishInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  found: z.array(playWordSearchSegmentSchema).max(MAX_WORD_SEARCH_WORDS),
})

export const playWordSearchFinishResponseSchema = z.strictObject({
  result: quizResultSchema,
  review: z
    .array(
      z.strictObject({
        word: z.string(),
        found: z.boolean(),
        row: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
        col: z.number().int().min(0).max(MAX_WORD_SEARCH_GRID_SIZE - 1),
        direction: z.enum(WORD_SEARCH_DIRECTIONS),
      }),
    )
    .optional(),
})

export type WordSearchDraftWords = z.infer<typeof wordSearchDraftWordsSchema>
export type WordSearchContent = z.infer<typeof wordSearchContentSchema>
export type WordSearchInput = z.infer<typeof wordSearchInputSchema>
export type WordSearchResponse = z.infer<typeof wordSearchResponseSchema>
export type PlayWordSearchResponse = z.infer<typeof playWordSearchResponseSchema>
export type PlayWordSearchSegment = z.infer<typeof playWordSearchSegmentSchema>
export type PlayWordSearchCheckInput = z.infer<typeof playWordSearchCheckInputSchema>
export type PlayWordSearchCheckResponse = z.infer<typeof playWordSearchCheckResponseSchema>
export type PlayWordSearchFinishInput = z.infer<typeof playWordSearchFinishInputSchema>
export type PlayWordSearchFinishResponse = z.infer<typeof playWordSearchFinishResponseSchema>
