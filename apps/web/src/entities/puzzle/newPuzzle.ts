import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, DEFAULT_PUZZLE_SIZE } from '@nataskium/shared/schemas'
import type { PuzzleInput } from './types'

export function newPuzzle(): PuzzleInput {
  return {
    title: '',
    showAnswers: false,
    gradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    content: { imageId: '', size: DEFAULT_PUZZLE_SIZE },
  }
}
