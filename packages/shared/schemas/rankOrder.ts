import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { introThemeKeySchema } from './introTheme'
import {
  PLAY_VERSION_MAX_LENGTH,
  imageIdSchema,
  quizIdSchema,
  quizBaseSettingsSchema,
  quizTimerSchema,
  requiredText,
  joinCodeSchema,
  shareTokenSchema,
} from './quiz'
import { hasNoUnsafeChars } from './textChars'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { quizResultSchema } from './quizResponses'

// Дублируются в CHECK quizzes_rankorder_questions_check
export const MIN_RANK_ORDER_ITEMS = 3
export const MAX_RANK_ORDER_ITEMS = 10
export const RANK_ORDER_PROMPT_MAX_LENGTH = 200
export const RANK_ORDER_LABEL_MAX_LENGTH = 40
export const RANK_ORDER_ITEM_TEXT_MAX_LENGTH = 120

const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'
const normalizeWhitespace = (text: string) => text.replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' ')

export const rankOrderKey = (text: string): string =>
  text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

// Верна ли карточка на своём месте: общая метрика для check, finish и оценивания
export const rankOrderCorrectPositions = (expectedTexts: readonly string[], submittedTexts: readonly string[]): boolean[] =>
  expectedTexts.map((text, index) => {
    const submitted = submittedTexts[index]
    return submitted !== undefined && rankOrderKey(submitted) === rankOrderKey(text)
  })

const optionalShortText = (maxLength: number) =>
  z
    .string()
    .trim()
    .overwrite(normalizeWhitespace)
    .max(maxLength, `Text must be at most ${maxLength} characters`)
    .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
    .default('')

export const rankOrderPromptSchema = optionalShortText(RANK_ORDER_PROMPT_MAX_LENGTH)
export const rankOrderLabelSchema = optionalShortText(RANK_ORDER_LABEL_MAX_LENGTH)

export const rankOrderItemSchema = z.strictObject({
  text: requiredText(RANK_ORDER_ITEM_TEXT_MAX_LENGTH),
  imageId: imageIdSchema.nullable().default(null),
})

export const rankOrderItemsSchema = z
  .array(rankOrderItemSchema)
  .min(MIN_RANK_ORDER_ITEMS, `At least ${MIN_RANK_ORDER_ITEMS} items are required`)
  .max(MAX_RANK_ORDER_ITEMS, `At most ${MAX_RANK_ORDER_ITEMS} items are allowed`)
  .superRefine((items, ctx) => {
    const seenTexts = new Set<string>()
    const seenImages = new Set<string>()
    items.forEach((item, index) => {
      const key = rankOrderKey(item.text)
      if (key !== '' && seenTexts.has(key)) {
        ctx.addIssue({ code: 'custom', path: [index, 'text'], message: 'Duplicate item' })
      }
      seenTexts.add(key)

      if (item.imageId !== null) {
        if (seenImages.has(item.imageId)) {
          ctx.addIssue({ code: 'custom', path: [index, 'imageId'], message: 'Duplicate image' })
        }
        seenImages.add(item.imageId)
      }
    })
  })

export const rankOrderContentSchema = z.strictObject({
  prompt: rankOrderPromptSchema,
  startLabel: rankOrderLabelSchema,
  endLabel: rankOrderLabelSchema,
  items: rankOrderItemsSchema,
})

const rankOrderBaseSettingsSchema = quizBaseSettingsSchema.pick({
  title: true,
  group: true,
  hiddenFromLibrary: true,
  timer: true,
  introTheme: true,
  showAnswers: true,
  gradingScale: true,
  customGradingScale: true,
})

// Оценка по проценту карточек на своих местах; вес = число карточек
export const rankOrderInputSchema = rankOrderBaseSettingsSchema
  .extend({
    showAnswers: z.boolean().default(true),
    gradingScale: quizBaseSettingsSchema.shape.gradingScale.default(null),
    prompt: rankOrderPromptSchema,
    startLabel: rankOrderLabelSchema,
    endLabel: rankOrderLabelSchema,
    items: rankOrderItemsSchema,
  })
  .strict()
  .superRefine(refineCustomGradingScale)

const imageUrlSchema = z.url({ protocol: /^https?$/ }).nullable()

export const rankOrderResponseItemSchema = z.object({
  text: z.string(),
  imageId: imageIdSchema.nullable(),
  imageUrl: imageUrlSchema,
})

export const rankOrderResponseSchema = rankOrderBaseSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  prompt: z.string(),
  startLabel: z.string(),
  endLabel: z.string(),
  items: z.array(rankOrderResponseItemSchema).max(MAX_RANK_ORDER_ITEMS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Перемешанные сервером карточки для страницы задания: без imageId и без правильных позиций
export const playRankOrderItemSchema = z.strictObject({
  text: z.string(),
  imageUrl: imageUrlSchema,
})

export const playRankOrderResponseSchema = z
  .object({
    type: z.literal('rankorder'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    isGraded: z.boolean(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    prompt: z.string(),
    startLabel: z.string(),
    endLabel: z.string(),
    items: z.array(playRankOrderItemSchema).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
  })
  .strict()

export const playRankOrderCheckInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  order: z
    .array(z.string().trim().min(1).max(RANK_ORDER_ITEM_TEXT_MAX_LENGTH))
    .min(MIN_RANK_ORDER_ITEMS)
    .max(MAX_RANK_ORDER_ITEMS),
})

export const playRankOrderCheckResponseSchema = z.strictObject({
  correctPositions: z.array(z.boolean()).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
  allCorrect: z.boolean(),
})

export const playRankOrderFinishInputSchema = playRankOrderCheckInputSchema

export const playRankOrderFinishResponseSchema = z.strictObject({
  result: quizResultSchema,
  review: z
    .strictObject({
      correctPositions: z.array(z.boolean()).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
      correctOrder: z.array(z.string()).min(MIN_RANK_ORDER_ITEMS).max(MAX_RANK_ORDER_ITEMS),
    })
    .optional(),
})

export type RankOrderItem = z.infer<typeof rankOrderItemSchema>
export type RankOrderContent = z.infer<typeof rankOrderContentSchema>
export type RankOrderResponseItem = z.infer<typeof rankOrderResponseItemSchema>
export type RankOrderInput = z.infer<typeof rankOrderInputSchema>
export type RankOrderResponse = z.infer<typeof rankOrderResponseSchema>
export type PlayRankOrderItem = z.infer<typeof playRankOrderItemSchema>
export type PlayRankOrderResponse = z.infer<typeof playRankOrderResponseSchema>
export type PlayRankOrderCheckInput = z.infer<typeof playRankOrderCheckInputSchema>
export type PlayRankOrderCheckResponse = z.infer<typeof playRankOrderCheckResponseSchema>

export type PlayRankOrderFinishInput = z.infer<typeof playRankOrderFinishInputSchema>
export type PlayRankOrderFinishResponse = z.infer<typeof playRankOrderFinishResponseSchema>
