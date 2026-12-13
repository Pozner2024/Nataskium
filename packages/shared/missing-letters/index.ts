export {
  expandGapsToLetterIndices,
  extractGapAnswers,
  isLetterChar,
  isMissingLettersMatch,
  mergeLetterIndicesToGaps,
  normalizeMissingLettersAnswer,
  normalizeMissingLettersLine,
  normalizeMissingLettersMultiline,
  normalizeTextWithGaps,
  remapGapsOnTextEdit,
  splitByGaps,
  toCodePoints,
} from './normalize'
export type { GapSpan } from './normalize'
export { suggestDistractors } from './distractors'
