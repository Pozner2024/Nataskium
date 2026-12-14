import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { quizApi, type ActivityStatItem, type ActivityStatsResponse } from '@/entities/quiz'
import { authorizedRequest } from '@/features/auth'
import { ApiError } from '@/shared'

export type ActivityStatsStatus = 'loading' | 'ready' | 'notFound' | 'error'
export type ActivityStatsSort = 'hardest' | 'order'

const NOT_FOUND_STATUS = 404

export function useActivityStats(activityId: Ref<string>) {
  const stats = ref<ActivityStatsResponse | null>(null)
  const status = ref<ActivityStatsStatus>('loading')
  const sortMode = ref<ActivityStatsSort>('hardest')
  const isRefreshing = ref(false)
  const isRefreshFailed = ref(false)
  const isResetting = ref(false)
  const isResetFailed = ref(false)

  let activeRequestId = 0

  const sortedItems = computed<ActivityStatItem[]>(() => {
    const items = stats.value?.items ?? []
    if (sortMode.value === 'order') return items
    return [...items].sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1) || a.index - b.index)
  })

  const hardestItem = computed<ActivityStatItem | null>(() => {
    const items = stats.value?.items ?? []
    let hardest: ActivityStatItem | null = null
    for (const item of items) {
      if (item.errorRate === null || item.errorRate <= 0) continue
      if (hardest === null || item.errorRate > (hardest.errorRate ?? 0)) hardest = item
    }
    return hardest
  })

  async function load(options: { background?: boolean } = {}): Promise<void> {
    const id = activityId.value
    const requestId = ++activeRequestId
    const background = options.background === true && stats.value !== null

    isRefreshFailed.value = false
    isResetFailed.value = false
    if (background) {
      isRefreshing.value = true
    } else {
      status.value = 'loading'
    }

    try {
      const response = await authorizedRequest((accessToken) => quizApi.getStats(id, accessToken))
      if (requestId !== activeRequestId) return
      stats.value = response
      status.value = 'ready'
    } catch (error) {
      if (requestId !== activeRequestId) return
      if (error instanceof ApiError && error.status === NOT_FOUND_STATUS) {
        stats.value = null
        status.value = 'notFound'
      } else if (background) {
        isRefreshFailed.value = true
      } else {
        status.value = 'error'
      }
    } finally {
      if (requestId === activeRequestId) isRefreshing.value = false
    }
  }

  async function reset(): Promise<boolean> {
    if (isResetting.value || stats.value === null) return false
    const id = activityId.value
    isResetting.value = true
    isRefreshFailed.value = false
    isResetFailed.value = false
    try {
      await authorizedRequest((accessToken) => quizApi.resetStats(id, accessToken))
      if (activityId.value === id && stats.value !== null) {
        stats.value = {
          ...stats.value,
          completions: 0,
          averagePercent: null,
          items: stats.value.items.map((item) => ({ ...item, attempts: 0, correct: 0, wrong: 0, errorRate: null })),
        }
      }
      return true
    } catch {
      if (activityId.value === id) isResetFailed.value = true
      return false
    } finally {
      isResetting.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  watch(activityId, (nextId, prevId) => {
    if (nextId === prevId) return
    stats.value = null
    void load()
  })

  return {
    stats,
    status,
    sortMode,
    sortedItems,
    hardestItem,
    isRefreshing,
    isRefreshFailed,
    isResetting,
    isResetFailed,
    load,
    reset,
  }
}
