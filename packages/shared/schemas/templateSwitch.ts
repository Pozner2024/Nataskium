import { z } from './zod'
import { activityKindSchema } from './activity'
import { quizIdSchema } from './quiz'

export const compatibleTemplateInfoSchema = z.strictObject({
  type: activityKindSchema,
  keptCount: z.number().int().min(1),
  totalCount: z.number().int().min(1),
})

export const compatibleTemplatesResponseSchema = z.object({
  compatibleTemplates: z.array(activityKindSchema),
  details: z.array(compatibleTemplateInfoSchema),
})

export const convertActivityInputSchema = z.strictObject({
  targetType: activityKindSchema,
})

export const convertActivityResponseSchema = z.object({
  quizId: quizIdSchema,
  type: activityKindSchema,
})

export const libraryTakeInputSchema = z.strictObject({
  targetType: activityKindSchema.optional(),
})

export type CompatibleTemplateInfo = z.infer<typeof compatibleTemplateInfoSchema>
export type CompatibleTemplatesResponse = z.infer<typeof compatibleTemplatesResponseSchema>
export type ConvertActivityInput = z.infer<typeof convertActivityInputSchema>
export type ConvertActivityResponse = z.infer<typeof convertActivityResponseSchema>
export type LibraryTakeInput = z.infer<typeof libraryTakeInputSchema>
