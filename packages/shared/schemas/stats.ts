import { z } from 'zod'
import {
  FLIP_PAIRS_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  activityKindSchema,
  type ActivityKind,
} from './activity'
import { comboBlockKindSchema } from './combo'
import { quizIdSchema } from './quiz'

export const STATS_UNSUPPORTED_ACTIVITIES = [FLIP_PAIRS_ACTIVITY, RANK_ORDER_ACTIVITY] as const

const UNSUPPORTED_SET: ReadonlySet<ActivityKind> = new Set(STATS_UNSUPPORTED_ACTIVITIES)

export function isStatsSupportedActivity(type: ActivityKind): boolean {
  return !UNSUPPORTED_SET.has(type)
}

export const activityStatItemSchema = z.strictObject({
  index: z.number().int().min(0),
  label: z.string(),
  sublabel: z.string().nullable(),
  blockKind: comboBlockKindSchema.optional(),
  attempts: z.number().int().min(0),
  correct: z.number().int().min(0),
  wrong: z.number().int().min(0),
  // null при attempts === 0
  errorRate: z.number().int().min(0).max(100).nullable(),
})

export const activityStatsResponseSchema = z.strictObject({
  activityId: quizIdSchema,
  type: activityKindSchema,
  title: z.string(),
  supported: z.boolean(),
  completions: z.number().int().min(0),
  // null при completions === 0
  averagePercent: z.number().int().min(0).max(100).nullable(),
  items: z.array(activityStatItemSchema),
})

export type ActivityStatItem = z.infer<typeof activityStatItemSchema>
export type ActivityStatsResponse = z.infer<typeof activityStatsResponseSchema>
