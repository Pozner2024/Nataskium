import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { introThemeKeySchema } from './introTheme'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { joinCodeSchema, quizBaseSettingsSchema, quizIdSchema, quizTimerSchema, shareTokenSchema, versionSchema } from './quiz'
import { quizResultSchema } from './quizResponses'
import { hasNoUnsafeChars } from './textChars'
import { rawTextLimit } from './rawTextLimit'

// Дублируются в CHECK quizzes_anagram_questions_check
export const MIN_ANAGRAM_ITEMS = 2
export const MAX_ANAGRAM_ITEMS = 20
export const ANAGRAM_WORD_MIN_LENGTH = 2
export const ANAGRAM_WORD_MAX_LENGTH = 20
export const ANAGRAM_HINT_MAX_LENGTH = 120

const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'
const WHITESPACE_PATTERN = /\s/

// Case-folding через toUpperCase().toLowerCase(): немецкая 'ß' -> 'SS' -> 'ss' совпадает с верхним регистром плиток
export const anagramKey = (text: string): string => text.normalize('NFC').trim().toUpperCase().toLowerCase()

const anagramWordSchema = z
  .string()
  .trim()
  .min(1, 'Text is required')
  .max(...rawTextLimit(ANAGRAM_WORD_MAX_LENGTH, `Text must be at most ${ANAGRAM_WORD_MAX_LENGTH} characters`))
  .refine((text) => !WHITESPACE_PATTERN.test(text), 'Word must not contain spaces')
  .refine((text) => [...text.normalize('NFC').toUpperCase()].length >= ANAGRAM_WORD_MIN_LENGTH, `Word must be at least ${ANAGRAM_WORD_MIN_LENGTH} characters`)
  .refine((text) => [...text.normalize('NFC').toUpperCase()].length <= ANAGRAM_WORD_MAX_LENGTH, `Text must be at most ${ANAGRAM_WORD_MAX_LENGTH} characters`)
  .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
  .refine((text) => new Set([...anagramKey(text)]).size >= 2, 'Word must have at least 2 different characters')

const anagramHintSchema = z
  .string()
  .trim()
  .max(ANAGRAM_HINT_MAX_LENGTH, `Text must be at most ${ANAGRAM_HINT_MAX_LENGTH} characters`)
  .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
  .default('')

export const anagramItemSchema = z.strictObject({
  word: anagramWordSchema,
  hint: anagramHintSchema,
})

export const anagramItemsSchema = z
  .array(anagramItemSchema)
  .min(MIN_ANAGRAM_ITEMS, `At least ${MIN_ANAGRAM_ITEMS} words are required`)
  .max(MAX_ANAGRAM_ITEMS, `At most ${MAX_ANAGRAM_ITEMS} words are allowed`)
  .superRefine((items, ctx) => {
    const seen = new Set<string>()
    items.forEach((item, index) => {
      const key = anagramKey(item.word)
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: [index, 'word'], message: 'Duplicate word' })
      }
      seen.add(key)
    })
  })

const anagramSettingsSchema = quizBaseSettingsSchema

export const anagramInputSchema = anagramSettingsSchema
  .extend({ shuffleQuestions: z.boolean().default(false), items: anagramItemsSchema })
  .strict()
  .superRefine(refineCustomGradingScale)

export const anagramResponseSchema = anagramSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  shuffleQuestions: z.boolean().optional(),
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  items: z
    .array(
      z.object({
        word: z.string(),
        hint: z.string(),
      }),
    )
    .max(MAX_ANAGRAM_ITEMS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Для ученика: перемешанные сервером буквы в верхнем регистре и необязательная подсказка.
// targetLetters передаётся только при showAnswers: true — для подсветки букв, вставших на своё место
export const playAnagramItemSchema = z.strictObject({
  letters: z.array(z.string().min(1).max(4)).min(ANAGRAM_WORD_MIN_LENGTH).max(ANAGRAM_WORD_MAX_LENGTH),
  hint: z.string(),
  targetLetters: z.array(z.string().min(1).max(4)).min(ANAGRAM_WORD_MIN_LENGTH).max(ANAGRAM_WORD_MAX_LENGTH).optional(),
})

export const playAnagramResponseSchema = z
  .object({
    type: z.literal('anagram'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    shuffleQuestions: z.boolean().optional(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    items: z.array(playAnagramItemSchema).max(MAX_ANAGRAM_ITEMS),
  })
  .strict()

export const anagramAnswerSchema = z
  .string()
  .min(1)
  .max(ANAGRAM_WORD_MAX_LENGTH * 2)
  .refine((text) => [...text].length <= ANAGRAM_WORD_MAX_LENGTH, `Text must be at most ${ANAGRAM_WORD_MAX_LENGTH} characters`)

export const playAnagramCheckInputSchema = z
  .object({
    version: versionSchema,
    index: z.number().int().min(0).max(MAX_ANAGRAM_ITEMS - 1),
    answer: anagramAnswerSchema,
  })
  .strict()

export const playAnagramCheckResponseSchema = z.object({
  correct: z.boolean(),
  rightWord: z.string(),
})

export const playAnagramFinishInputSchema = z
  .object({
    version: versionSchema,
    answers: z
      .array(anagramAnswerSchema.nullable())
      .min(MIN_ANAGRAM_ITEMS)
      .max(MAX_ANAGRAM_ITEMS),
  })
  .strict()

export const playAnagramFinishResponseSchema = z.object({
  result: quizResultSchema,
  review: z
    .array(
      z.object({
        correct: z.boolean(),
        rightWord: z.string(),
      }),
    )
    .max(MAX_ANAGRAM_ITEMS)
    .optional(),
})

export type AnagramItem = z.infer<typeof anagramItemSchema>
export type AnagramInput = z.infer<typeof anagramInputSchema>
export type AnagramResponse = z.infer<typeof anagramResponseSchema>
export type PlayAnagramItem = z.infer<typeof playAnagramItemSchema>
export type PlayAnagramResponse = z.infer<typeof playAnagramResponseSchema>
export type PlayAnagramCheckInput = z.infer<typeof playAnagramCheckInputSchema>
export type PlayAnagramCheckResponse = z.infer<typeof playAnagramCheckResponseSchema>
export type PlayAnagramFinishInput = z.infer<typeof playAnagramFinishInputSchema>
export type PlayAnagramFinishResponse = z.infer<typeof playAnagramFinishResponseSchema>
