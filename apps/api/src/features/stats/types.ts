import type { ActivityKind, ComboBlockKind } from '@nataskium/shared/schemas'

export type StatItemDescriptor = {
  label: string
  sublabel: string | null
  blockKind?: ComboBlockKind
}

export type OwnedActivityForStats = {
  id: string
  type: ActivityKind
  title: string
  questions: unknown
}

export type StoredItemStat = {
  itemIndex: number
  attempts: number
  correct: number
}

export type StoredActivityStats = {
  contentHash: string
  completions: number
  percentSum: bigint
  items: StoredItemStat[]
}

export type CompletionStatsRecord = {
  quizId: string
  contentHash: string
  percent: number
  itemCorrect: readonly boolean[]
  // Проверка актуальности содержимого под блокировкой: запоздалый finish старой версии не перезапишет новую статистику
  matchesCurrentContent: (type: string, questions: unknown) => boolean
}

export type StatsRepository = {
  findOwnedActivity(id: string, teacherId: string): Promise<OwnedActivityForStats | null>
  findStats(quizId: string): Promise<StoredActivityStats | null>
  recordCompletion(record: CompletionStatsRecord): Promise<void>
  deleteStats(quizId: string): Promise<void>
}
