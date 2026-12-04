import type { PlayAnagramFinishResponse } from '@/entities/anagram'

export type AnagramStatus = 'loading' | 'ready' | 'notFound' | 'changed' | 'failed'
export type AnagramReview = NonNullable<PlayAnagramFinishResponse['review']>
export type StepFeedback = { correct: boolean; rightWord: string }
