import { z } from 'zod'
import {
  ALL_GRADING_SCALE_TYPES,
  CUSTOM_SCALE_LABEL_MAX_LENGTH,
  MAX_CUSTOM_SCALE_STEPS,
  MIN_CUSTOM_SCALE_STEPS,
} from '../grading'
import { requiredText } from './quiz'

export const gradingScaleValueSchema = z.enum(ALL_GRADING_SCALE_TYPES)

export const customGradeThresholdSchema = z.strictObject({
  minPercent: z.number().int().min(0).max(100),
  label: requiredText(CUSTOM_SCALE_LABEL_MAX_LENGTH),
})

export const customGradingScaleSchema = z
  .array(customGradeThresholdSchema)
  .min(MIN_CUSTOM_SCALE_STEPS, `At least ${MIN_CUSTOM_SCALE_STEPS} steps are required`)
  .max(MAX_CUSTOM_SCALE_STEPS, `At most ${MAX_CUSTOM_SCALE_STEPS} steps are allowed`)
  .superRefine((steps, ctx) => {
    const seenPercents = new Set<number>()
    let hasZero = false
    steps.forEach((step, index) => {
      if (step.minPercent === 0) hasZero = true
      if (seenPercents.has(step.minPercent)) {
        ctx.addIssue({ code: 'custom', path: [index, 'minPercent'], message: 'Duplicate threshold' })
      }
      seenPercents.add(step.minPercent)
    })
    if (!hasZero) {
      ctx.addIssue({ code: 'custom', path: [], message: 'Threshold for 0% is required' })
    }
  })
  .transform((steps) => [...steps].sort((a, b) => b.minPercent - a.minPercent))

export type CustomGradeThreshold = z.infer<typeof customGradeThresholdSchema>
export type CustomGradingScale = z.infer<typeof customGradingScaleSchema>
