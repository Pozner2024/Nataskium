import { z } from './zod'
import {
  ACTIVITY_KINDS,
  activityKindSchema,
  type ActivityKind,
} from './activity'
import { comboBlockKindSchema } from './combo'
import { quizIdSchema } from './quiz'

export const ACTIVITY_STATS_BATCH_SIZE = 5
const STATS_SUPPORT = {
  quiz: true,
  matching: true,
  truefalse: true,
  fillblanks: true,
  groupsort: true,
  anagram: true,
  flippairs: false,
  crossword: true,
  wordsearch: true,
  rankorder: false,
  shortanswer: true,
  missingletters: true,
  puzzle: false,
  combo: true,
} as const satisfies Record<ActivityKind, boolean>

type SupportedActivity = {
  [K in ActivityKind]: typeof STATS_SUPPORT[K] extends true ? K : never
}[ActivityKind]

export function isStatsSupportedActivity(type: ActivityKind): type is SupportedActivity {
  return STATS_SUPPORT[type]
}

export const STATS_UNSUPPORTED_ACTIVITIES = ACTIVITY_KINDS.filter((type) => !isStatsSupportedActivity(type))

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
  // Только опубликованные полные группы, без количества ещё не опубликованных прохождений.
  completions: z.number().int().min(0).multipleOf(ACTIVITY_STATS_BATCH_SIZE),
  // null при completions === 0
  averagePercent: z.number().int().min(0).max(100).nullable(),
  items: z.array(activityStatItemSchema),
}).refine(({ completions, averagePercent, items }) => completions > 0 || (averagePercent === null && items.length === 0), {
  message: 'Unpublished statistics cannot contain results',
})

export type ActivityStatItem = z.infer<typeof activityStatItemSchema>
export type ActivityStatsResponse = z.infer<typeof activityStatsResponseSchema>
