import type { Locale } from '@nataskium/shared/locales'
import {
  AI_AGE_RANGES,
  AI_DEFAULT_ITEM_COUNT,
  AI_ITEM_COUNT_BOUNDS,
  AI_PROMPT_MAX_LENGTH,
  type AiAgeRange,
} from '@nataskium/shared/schemas'

export const MAX_PROMPT_LENGTH = AI_PROMPT_MAX_LENGTH
export const DEFAULT_ITEM_COUNT = AI_DEFAULT_ITEM_COUNT
export const AGE_RANGES = AI_AGE_RANGES
export type AgeRange = AiAgeRange
export const COUNT_BOUNDS = AI_ITEM_COUNT_BOUNDS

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
