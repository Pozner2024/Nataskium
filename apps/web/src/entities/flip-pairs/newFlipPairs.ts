import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_FLIP_PAIRS } from '@nataskium/shared/schemas'
import type { FlipPairsInput } from './types'

export function newFlipPairs(): FlipPairsInput {
  return {
    title: '',
    showAnswers: false,
    gradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    cards: Array.from({ length: MIN_FLIP_PAIRS }, () => ({ text: '', imageId: null })),
  }
}
