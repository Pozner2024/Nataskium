import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { groupSortPlayApi, type PlayGroupSortFinishResponse } from '@/entities/group-sort'
import { usePlaySession } from '@/features/play-core'
import type { GroupSortReview } from './types'

type GroupSortPhase = 'play' | 'result'

export const useGroupSortPlayStore = defineStore('group-sort-play', () => {
  const groups = ref<string[]>([])
  const items = ref<string[]>([])
  // assignments[itemIndex] — индекс выбранной группы; null — карточка в общем пуле
  const assignments = ref<(number | null)[]>([])
  const picked = ref<number | null>(null)
  const phase = ref<GroupSortPhase>('play')
  const review = ref<GroupSortReview | null>(null)

  const session = usePlaySession({
    type: 'groupsort',
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      groups.value = []
      items.value = []
      assignments.value = []
      picked.value = null
      phase.value = 'play'
      review.value = null
    },
    apply: (response) => {
      groups.value = response.groups
      items.value = response.items
      assignments.value = response.items.map(() => null)
      return response
    },
    finish: (source, version) =>
      groupSortPlayApi.finish(source, {
        version,
        answers: items.value.map((item, index) => ({ item, groupIndex: assignments.value[index] ?? null })),
      }),
    showResult: (response: PlayGroupSortFinishResponse) => {
      review.value = response.review ?? null
      phase.value = 'result'
    },
    onExpire: () => {
      picked.value = null
    },
  })

  const totalCount = computed(() => items.value.length)
  const pool = computed(() =>
    items.value.map((_, index) => index).filter((index) => assignments.value[index] === null),
  )
  const assignedCount = computed(() => assignments.value.filter((groupIndex) => groupIndex !== null).length)
  const isComplete = computed(() => totalCount.value > 0 && pool.value.length === 0)
  const isLocked = computed(() => !session.isIdle.value)
  const canCheck = computed(() => isComplete.value && !isLocked.value)

  function itemsInGroup(groupIndex: number): number[] {
    const resultIndexes: number[] = []
    assignments.value.forEach((assignedGroup, itemIndex) => {
      if (assignedGroup === groupIndex) resultIndexes.push(itemIndex)
    })
    return resultIndexes
  }

  function pickItem(itemIndex: number): void {
    if (isLocked.value || items.value[itemIndex] === undefined) return
    picked.value = picked.value === itemIndex ? null : itemIndex
  }

  function clearPick(): void {
    picked.value = null
  }

  function placeItem(itemIndex: number, groupIndex: number): boolean {
    if (
      isLocked.value ||
      items.value[itemIndex] === undefined ||
      groupIndex < 0 ||
      groupIndex >= groups.value.length
    ) {
      return false
    }
    picked.value = null
    if (assignments.value[itemIndex] === groupIndex) return false
    const next = [...assignments.value]
    next[itemIndex] = groupIndex
    assignments.value = next
    return true
  }

  function returnItem(itemIndex: number): boolean {
    if (isLocked.value || assignments.value[itemIndex] === null || assignments.value[itemIndex] === undefined) {
      return false
    }
    const next = [...assignments.value]
    next[itemIndex] = null
    assignments.value = next
    if (picked.value === itemIndex) picked.value = null
    return true
  }

  async function check(): Promise<void> {
    if (canCheck.value) await session.finish()
  }

  return {
    ...session.store,
    groups, items, assignments, picked, phase, review,
    totalCount, pool, assignedCount, isComplete, isLocked, canCheck,
    itemsInGroup, pickItem, clearPick, placeItem, returnItem, load: session.start, check,
  }
})
