import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_RANK_ORDER_ITEMS } from '@nataskium/shared/schemas'
import type { RankOrderInput } from './types'

export function newRankOrder(): RankOrderInput {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    prompt: '',
    startLabel: '',
    endLabel: '',
    items: Array.from({ length: MIN_RANK_ORDER_ITEMS }, () => ({ text: '', imageId: null })),
  }
}
