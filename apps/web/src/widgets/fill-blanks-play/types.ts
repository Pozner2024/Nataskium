import type { PlayFillBlanksFinishResponse } from '@/entities/fill-blanks'

// replaced — индекс слова из банка, которое стояло в пропуске и вернулось к словам
export type PlaceOutcome = { replaced: number | null }

// Куда отпущено слово: пропуск по индексу или лоток (вернуть к словам)
export type DropTarget = { kind: 'blank'; index: number } | { kind: 'tray' }

export type FillBlanksReview = NonNullable<PlayFillBlanksFinishResponse['review']>
