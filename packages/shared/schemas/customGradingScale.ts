import { z } from './zod'
import {
  ALL_GRADING_SCALE_TYPES,
  CUSTOM_GRADING_SCALE,
  CUSTOM_SCALE_LABEL_MAX_LENGTH,
  MAX_CUSTOM_SCALE_STEPS,
  MIN_CUSTOM_SCALE_STEPS,
  type GradingScaleValue,
} from '../grading'
import { hasNoUnsafeChars } from './textChars'

export const gradingScaleValueSchema = z.enum(ALL_GRADING_SCALE_TYPES)

const customScaleLabelSchema = z
  .string()
  .trim()
  .overwrite((text) => text.replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' '))
  .min(1, 'Text is required')
  .max(CUSTOM_SCALE_LABEL_MAX_LENGTH, `Text must be at most ${CUSTOM_SCALE_LABEL_MAX_LENGTH} characters`)
  .refine((text) => hasNoUnsafeChars(text), { error: 'Text contains invalid characters' })

export const customGradeThresholdSchema = z.strictObject({
  minPercent: z.number().int().min(0).max(100),
  label: customScaleLabelSchema,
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

export const customGradingScaleResponseSchema = z
  .array(z.object({ minPercent: z.number().int(), label: z.string() }))
  .nullable()
  .default(null)

export function refineCustomGradingScale(
  value: { gradingScale: GradingScaleValue | null; customGradingScale: readonly CustomGradeThreshold[] | null },
  ctx: z.RefinementCtx,
): void {
  if (value.gradingScale === CUSTOM_GRADING_SCALE && value.customGradingScale === null) {
    ctx.addIssue({ code: 'custom', path: ['customGradingScale'], message: 'Custom grading scale is required' })
  }
  if (value.gradingScale !== CUSTOM_GRADING_SCALE && value.customGradingScale !== null) {
    ctx.addIssue({ code: 'custom', path: ['customGradingScale'], message: 'Custom grading scale must be null' })
  }
}

export type CustomGradeThreshold = z.infer<typeof customGradeThresholdSchema>
export type CustomGradingScale = z.infer<typeof customGradingScaleSchema>
