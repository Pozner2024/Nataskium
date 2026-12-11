import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { GroupSortInput } from './types'

export function newGroupSort(): GroupSortInput {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    groups: [
      { name: '', items: ['', ''] },
      { name: '', items: ['', ''] },
    ],
  }
}
