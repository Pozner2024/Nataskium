import type { PlayGroupSortFinishResponse } from '@/entities/group-sort'

export type GroupSortStatus = 'loading' | 'ready' | 'notFound' | 'changed' | 'failed'
export type GroupSortReview = NonNullable<PlayGroupSortFinishResponse['review']>
