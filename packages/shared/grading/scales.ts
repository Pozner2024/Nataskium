import type { GradeThreshold } from './grading'

export const GRADING_SCALE_TYPES = ['ten', 'five', 'letter', 'twelve', 'german', 'passfail'] as const

export type GradingScaleType = (typeof GRADING_SCALE_TYPES)[number]

export const CUSTOM_GRADING_SCALE = 'custom' as const
export const ALL_GRADING_SCALE_TYPES = [...GRADING_SCALE_TYPES, CUSTOM_GRADING_SCALE] as const
export type GradingScaleValue = (typeof ALL_GRADING_SCALE_TYPES)[number]

export const MIN_CUSTOM_SCALE_STEPS = 2
export const MAX_CUSTOM_SCALE_STEPS = 12
export const CUSTOM_SCALE_LABEL_MAX_LENGTH = 20

export const DEFAULT_CUSTOM_SCALE: readonly GradeThreshold[] = [
  { minPercent: 85, label: '5' },
  { minPercent: 70, label: '4' },
  { minPercent: 50, label: '3' },
  { minPercent: 0, label: '2' },
]

// Порог 0 есть у каждой шкалы: оценка ставится при любом проценте
export const GRADING_SCALES: Record<GradingScaleType, readonly GradeThreshold[]> = {
  five: [
    { minPercent: 85, label: '5' },
    { minPercent: 70, label: '4' },
    { minPercent: 50, label: '3' },
    { minPercent: 0, label: '2' },
  ],
  ten: [
    { minPercent: 95, label: '10' },
    { minPercent: 85, label: '9' },
    { minPercent: 75, label: '8' },
    { minPercent: 65, label: '7' },
    { minPercent: 55, label: '6' },
    { minPercent: 45, label: '5' },
    { minPercent: 35, label: '4' },
    { minPercent: 25, label: '3' },
    { minPercent: 15, label: '2' },
    { minPercent: 0, label: '1' },
  ],
  letter: [
    { minPercent: 90, label: 'A' },
    { minPercent: 80, label: 'B' },
    { minPercent: 70, label: 'C' },
    { minPercent: 60, label: 'D' },
    { minPercent: 0, label: 'F' },
  ],
  twelve: [
    { minPercent: 95, label: '12' },
    { minPercent: 88, label: '11' },
    { minPercent: 80, label: '10' },
    { minPercent: 72, label: '9' },
    { minPercent: 64, label: '8' },
    { minPercent: 56, label: '7' },
    { minPercent: 48, label: '6' },
    { minPercent: 40, label: '5' },
    { minPercent: 32, label: '4' },
    { minPercent: 24, label: '3' },
    { minPercent: 15, label: '2' },
    { minPercent: 0, label: '1' },
  ],
  german: [
    { minPercent: 92, label: '1' },
    { minPercent: 81, label: '2' },
    { minPercent: 67, label: '3' },
    { minPercent: 50, label: '4' },
    { minPercent: 30, label: '5' },
    { minPercent: 0, label: '6' },
  ],
  passfail: [
    { minPercent: 60, label: 'pass' },
    { minPercent: 0, label: 'fail' },
  ],
}

export function resolveGradingThresholds(
  scale: GradingScaleValue | null,
  customThresholds?: readonly GradeThreshold[] | null,
): readonly GradeThreshold[] | null {
  if (scale === null) return null
  if (scale === CUSTOM_GRADING_SCALE) {
    return customThresholds && customThresholds.length > 0 ? customThresholds : null
  }
  return GRADING_SCALES[scale]
}
