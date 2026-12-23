import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { imageIdSchema, joinCodeSchema, quizBaseSettingsSchema, quizIdSchema, shareTokenSchema } from './quiz'

export const PUZZLE_SIZES = [2, 3, 4, 5] as const
export type PuzzleSize = typeof PUZZLE_SIZES[number]
export const DEFAULT_PUZZLE_SIZE = 3 satisfies PuzzleSize

const sizeSchema = z.literal(PUZZLE_SIZES)
const imageUrlSchema = z.url({ protocol: /^https?$/ })

export const puzzleContentSchema = z.strictObject({
  imageId: imageIdSchema,
  size: sizeSchema,
})

const settings = quizBaseSettingsSchema.pick({ title: true, group: true, hiddenFromLibrary: true, timer: true, introTheme: true })

export const puzzleInputSchema = settings.extend({
  showAnswers: z.literal(false).default(false),
  gradingScale: z.literal(null).default(null),
  content: puzzleContentSchema,
}).strict()

export const puzzleResponseSchema = puzzleInputSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  imageUrl: imageUrlSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

export const playPuzzleResponseSchema = z.strictObject({
  type: z.literal('puzzle'),
  ...playSwitchMetaShape,
  ...settings.pick({ title: true, timer: true, introTheme: true }).shape,
  version: z.string().min(1),
  size: sizeSchema,
  imageUrl: imageUrlSchema,
})

export type PuzzleContent = z.infer<typeof puzzleContentSchema>
export type PuzzleInput = z.infer<typeof puzzleInputSchema>
export type PuzzleResponse = z.infer<typeof puzzleResponseSchema>
export type PlayPuzzleResponse = z.infer<typeof playPuzzleResponseSchema>
