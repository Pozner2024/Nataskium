import { z } from './zod'
import type { ActivityKind } from './activity'
import { playAnagramResponseSchema } from './anagram'
import { playComboResponseSchema } from './combo'
import { playCrosswordResponseSchema } from './crossword'
import { playFillBlanksResponseSchema } from './fillBlanks'
import { playFlipPairsResponseSchema } from './flipPairs'
import { playGroupSortResponseSchema } from './groupSort'
import { playMatchingResponseSchema } from './matching'
import { playMissingLettersResponseSchema } from './missingLetters'
import { playPuzzleResponseSchema } from './puzzle'
import { playQuizResponseSchema } from './quizResponses'
import { playRankOrderResponseSchema } from './rankOrder'
import { playShortAnswerResponseSchema } from './shortAnswer'
import { playTrueFalseResponseSchema } from './trueFalse'
import { playWordSearchResponseSchema } from './wordSearch'

// Ответ GET /api/play/:token для задания любого типа. Отдельный файл: в activity.ts он дал бы цикл activity → matching → quiz → library → activity
export const playActivityResponseSchema = z.discriminatedUnion('type', [
  playQuizResponseSchema,
  playMatchingResponseSchema,
  playTrueFalseResponseSchema,
  playFillBlanksResponseSchema,
  playGroupSortResponseSchema,
  playAnagramResponseSchema,
  playFlipPairsResponseSchema,
  playCrosswordResponseSchema,
  playWordSearchResponseSchema,
  playRankOrderResponseSchema,
  playShortAnswerResponseSchema,
  playMissingLettersResponseSchema,
  playPuzzleResponseSchema,
  playComboResponseSchema,
])

export type PlayActivityResponse = z.infer<typeof playActivityResponseSchema>

type AssertEqual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const _playActivityKindsMatch: AssertEqual<PlayActivityResponse['type'], ActivityKind> = true
void _playActivityKindsMatch
