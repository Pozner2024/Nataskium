import type { Locale } from '@nataskium/shared/locales'
import {
  MAX_FILL_BLANKS,
  MAX_MATCHING_PAIRS,
  MAX_QUESTIONS,
  MAX_TRUE_FALSE_ITEMS,
  MIN_FILL_BLANKS,
  MIN_MATCHING_PAIRS,
  MIN_QUESTIONS,
  MIN_TRUE_FALSE_ITEMS,
  type ActivityKind,
} from '@nataskium/shared/schemas'

export const MAX_PROMPT_LENGTH = 4000
export const DEFAULT_ITEM_COUNT = 10

export const AGE_RANGES = ['3-5', '6-8', '9-11', '12-14', '15-17', 'university', 'professional', 'other'] as const
export type AgeRange = (typeof AGE_RANGES)[number]

export const COUNT_BOUNDS: Record<ActivityKind, { min: number; max: number }> = {
  quiz: { min: MIN_QUESTIONS, max: MAX_QUESTIONS },
  matching: { min: MIN_MATCHING_PAIRS, max: MAX_MATCHING_PAIRS },
  truefalse: { min: MIN_TRUE_FALSE_ITEMS, max: MAX_TRUE_FALSE_ITEMS },
  fillblanks: { min: MIN_FILL_BLANKS, max: MAX_FILL_BLANKS },
}

export const LOCALE_LABELS: Record<Locale, string> = {
  ru: 'Русский',
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
}

export type IntegerParse = { value: number } | { error: 'range' | 'integer' }

export function parseIntegerInRange(text: string, min: number, max: number): IntegerParse {
  const num = text.trim() === '' ? Number.NaN : Number(text)
  if (!Number.isFinite(num)) return { error: 'range' }
  if (!Number.isInteger(num)) return { error: 'integer' }
  if (num < min || num > max) return { error: 'range' }
  return { value: num }
}
