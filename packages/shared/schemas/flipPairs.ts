import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { introThemeKeySchema } from './introTheme'
import { imageIdSchema, joinCodeSchema, quizBaseSettingsSchema, quizIdSchema, quizTimerSchema, shareTokenSchema } from './quiz'
import { hasNoUnsafeChars } from './textChars'

// Дублируются в CHECK quizzes_flippairs_questions_check
export const MIN_FLIP_PAIRS = 2
export const MAX_FLIP_PAIRS = 12
export const FLIP_PAIRS_CARD_TEXT_MAX_LENGTH = 60

const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'
const normalizeWhitespace = (text: string) => text.replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' ')

export const flipPairsKey = (text: string): string =>
  text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

const cardTextSchema = z
  .string()
  .trim()
  .overwrite(normalizeWhitespace)
  .max(FLIP_PAIRS_CARD_TEXT_MAX_LENGTH, {
    error: `Text must be at most ${FLIP_PAIRS_CARD_TEXT_MAX_LENGTH} characters`,
    abort: true,
  })
  .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
  .default('')

export const flipPairsCardSchema = z
  .strictObject({
    text: cardTextSchema,
    imageId: imageIdSchema.nullable().default(null),
  })
  .superRefine((card, ctx) => {
    if (card.text === '' && card.imageId === null) {
      ctx.addIssue({ code: 'custom', path: ['text'], message: 'Text or image is required' })
    }
  })

export const flipPairsCardsSchema = z
  .array(flipPairsCardSchema)
  .min(MIN_FLIP_PAIRS, `At least ${MIN_FLIP_PAIRS} cards are required`)
  .max(MAX_FLIP_PAIRS, `At most ${MAX_FLIP_PAIRS} cards are allowed`)
  .superRefine((cards, ctx) => {
    const seenImages = new Set<string>()
    const seenTextsWithoutImage = new Set<string>()
    cards.forEach((card, index) => {
      if (card.imageId !== null) {
        if (seenImages.has(card.imageId)) {
          ctx.addIssue({ code: 'custom', path: [index, 'imageId'], message: 'Duplicate image' })
        }
        seenImages.add(card.imageId)
        return
      }
      const key = flipPairsKey(card.text)
      if (key !== '' && seenTextsWithoutImage.has(key)) {
        ctx.addIssue({ code: 'custom', path: [index, 'text'], message: 'Duplicate card' })
      }
      seenTextsWithoutImage.add(key)
    })
  })

const flipPairsBaseSettingsSchema = quizBaseSettingsSchema.pick({
  title: true,
  group: true,
  hiddenFromLibrary: true,
  timer: true,
  introTheme: true,
})

// «Открой пары» всегда без оценки и без показа ответов (ADR-0021)
export const flipPairsInputSchema = flipPairsBaseSettingsSchema
  .extend({
    showAnswers: z.literal(false).default(false),
    gradingScale: z.literal(null).default(null),
    cards: flipPairsCardsSchema,
  })
  .strict()

const imageUrlSchema = z.url({ protocol: /^https?$/ }).nullable()

export const flipPairsResponseCardSchema = z.object({
  text: z.string(),
  imageId: imageIdSchema.nullable(),
  imageUrl: imageUrlSchema,
})

export const flipPairsResponseSchema = flipPairsBaseSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  showAnswers: z.literal(false),
  gradingScale: z.literal(null),
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  cards: z.array(flipPairsResponseCardSchema).max(MAX_FLIP_PAIRS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Удвоенная и перемешанная сервером колода для ученика: совпадение проверяется локально по pairId
export const playFlipPairsCardSchema = z.strictObject({
  pairId: z.number().int().min(0).max(MAX_FLIP_PAIRS - 1),
  text: z.string(),
  imageUrl: imageUrlSchema,
})

export const playFlipPairsResponseSchema = z
  .object({
    type: z.literal('flippairs'),
    ...playSwitchMetaShape,
    title: z.string(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    cards: z.array(playFlipPairsCardSchema).min(MIN_FLIP_PAIRS * 2).max(MAX_FLIP_PAIRS * 2),
  })
  .strict()

export type FlipPairsCard = z.infer<typeof flipPairsCardSchema>
export type FlipPairsResponseCard = z.infer<typeof flipPairsResponseCardSchema>
export type FlipPairsInput = z.infer<typeof flipPairsInputSchema>
export type FlipPairsResponse = z.infer<typeof flipPairsResponseSchema>
export type PlayFlipPairsCard = z.infer<typeof playFlipPairsCardSchema>
export type PlayFlipPairsResponse = z.infer<typeof playFlipPairsResponseSchema>
