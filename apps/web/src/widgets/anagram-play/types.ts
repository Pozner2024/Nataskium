import type { PlayAnagramFinishResponse } from '@/entities/anagram'

export type AnagramReview = NonNullable<PlayAnagramFinishResponse['review']>
export type StepFeedback = { correct: boolean; rightWord: string }
