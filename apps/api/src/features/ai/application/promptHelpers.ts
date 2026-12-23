import type { Locale } from '@nataskium/shared/locales'
import type { AiAgeRange } from '@nataskium/shared/schemas'
import { removeTags } from '../../../shared/utils'

export const LANGUAGE_NAMES: Record<Locale, string> = {
  ru: 'Russian',
  en: 'English',
  de: 'German',
  fr: 'French',
}

export const AGE_DESCRIPTIONS: Record<AiAgeRange, string> = {
  '3-5': 'young children aged 3-5 (very simple words and concepts)',
  '6-8': 'children aged 6-8 (early primary school)',
  '9-11': 'children aged 9-11 (upper primary school)',
  '12-14': 'students aged 12-14 (middle school)',
  '15-17': 'students aged 15-17 (high school)',
  university: 'university students',
  professional: 'adult professionals',
  other: 'general audience',
}

export const TEACHER_TOPIC_TAG_PATTERN = /<\/?teacher_topic\b[^>]*>/gi
export const RETRY_REMINDER =
  'Your previous output was not valid JSON matching the required schema. Return ONLY the raw JSON object with valid lengths and unique entries.'

const THINK_BLOCK_PATTERN = /<think>[\s\S]*?<\/think>/gi
const CODE_FENCE_PATTERN = /^```(?:json)?\s*([\s\S]*?)\s*```$/i

export function sanitizeTopic(prompt: string): string {
  return removeTags(prompt, TEACHER_TOPIC_TAG_PATTERN)
}

export function extractJsonRecord(raw: string): Record<string, unknown> | null {
  const withoutThink = raw.replace(THINK_BLOCK_PATTERN, '').trim()
  const fenceMatch = CODE_FENCE_PATTERN.exec(withoutThink)
  const unwrapped = (fenceMatch?.[1] ?? withoutThink).trim()

  const start = unwrapped.indexOf('{')
  const end = unwrapped.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(unwrapped.slice(start, end + 1))
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  return parsed as Record<string, unknown>
}
