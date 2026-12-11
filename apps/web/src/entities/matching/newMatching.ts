import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_MATCHING_PAIRS } from '@nataskium/shared/schemas'
import type { MatchingInput, MatchingPair } from './types'

export function newPair(): MatchingPair {
  return { term: '', definition: '' }
}

// Сразу минимум пар
export function newMatching(): MatchingInput {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    pairs: Array.from({ length: MIN_MATCHING_PAIRS }, newPair),
  }
}
