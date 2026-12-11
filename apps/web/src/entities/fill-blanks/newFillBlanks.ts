import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { FillBlanksInput } from './types'

// Пустой связный текст (1 сегмент, 0 пропусков): сохраняет инвариант segments.length === blanks.length + 1
export function newFillBlanks(): FillBlanksInput {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    segments: [''],
    blanks: [],
  }
}
