import { z } from './zod'
import { localeSchema } from './auth'
import { requiredText } from './quiz'

export const ASSISTANT_MAX_BUDGET_MS = 15_000

export const ASSISTANT_CONTEXTS = ['home', 'library', 'editor', 'teacher', 'auth'] as const
export const ASSISTANT_QUESTION_MAX_LENGTH = 400
export const ASSISTANT_ANSWER_MAX_LENGTH = 2000

export const assistantContextSchema = z.enum(ASSISTANT_CONTEXTS)

export const assistantAskInputSchema = z.strictObject({
  question: requiredText(ASSISTANT_QUESTION_MAX_LENGTH),
  context: assistantContextSchema,
  locale: localeSchema,
})

export const assistantAskResponseSchema = z.object({
  answer: z.string().min(1).max(ASSISTANT_ANSWER_MAX_LENGTH),
})

export type AssistantContext = z.infer<typeof assistantContextSchema>
export type AssistantAskInput = z.infer<typeof assistantAskInputSchema>
export type AssistantAskResponse = z.infer<typeof assistantAskResponseSchema>
