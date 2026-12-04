import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { groupSortPlayApi, type PlayGroupSortResponse } from '@/entities/group-sort'
import { playApi, type QuizResult } from '@/entities/quiz'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import type { GroupSortReview, GroupSortStatus } from './types'

type GroupSortPhase = 'play' | 'result'

const MS_PER_SECOND = 1000
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

export const useGroupSortPlayStore = defineStore('group-sort-play', () => {
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const groups = ref<string[]>([])
  const items = ref<string[]>([])
  // assignments[itemIndex] — индекс выбранной группы; null — карточка в общем пуле
  const assignments = ref<(number | null)[]>([])
  const picked = ref<number | null>(null)
  const phase = ref<GroupSortPhase>('play')
  const status = ref<GroupSortStatus>('loading')
  const busy = ref(false)
  const result = ref<QuizResult | null>(null)
  const review = ref<GroupSortReview | null>(null)
  const startedAt = ref<number | null>(null)
  const timedOut = ref(false)
  const elapsedSeconds = ref<number | null>(null)
  const clockHeld = ref(false)

  let retryAction: (() => Promise<void>) | null = null
  let epoch = 0
  let finishing = false
  let paused = false
  let pausedElapsedMs: number | null = null

  const totalCount = computed(() => items.value.length)
  const pool = computed(() =>
    items.value.map((_, index) => index).filter((index) => assignments.value[index] === null),
  )
  const assignedCount = computed(() => assignments.value.filter((groupIndex) => groupIndex !== null).length)
  const isComplete = computed(() => totalCount.value > 0 && pool.value.length === 0)
  const isLocked = computed(() => phase.value !== 'play' || busy.value || timedOut.value || status.value !== 'ready')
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

  function activeSource(): PlaySource {
    if (source.value === null) throw new ApiError(NOT_FOUND_STATUS)
    return source.value
  }

  function fail(error: unknown, retryWith: (() => Promise<void>) | null): void {
    if (error instanceof ApiError && error.status === NOT_FOUND_STATUS) {
      status.value = 'notFound'
      return
    }
    if (error instanceof ApiError && error.status === CONFLICT_STATUS) {
      status.value = 'changed'
      return
    }
    retryAction = retryWith
    status.value = 'failed'
  }

  async function run(action: () => Promise<void>, pending: GroupSortStatus = 'ready'): Promise<void> {
    const runEpoch = epoch
    busy.value = true
    status.value = pending
    try {
      await action()
      if (runEpoch === epoch) status.value = 'ready'
    } catch (error) {
      if (runEpoch === epoch) fail(error, pending === 'loading' ? null : action)
    } finally {
      if (runEpoch === epoch) busy.value = false
    }
  }

  function reset(): void {
    epoch += 1
    busy.value = false
    title.value = ''
    showAnswers.value = false
    version.value = ''
    groups.value = []
    items.value = []
    assignments.value = []
    picked.value = null
    phase.value = 'play'
    result.value = null
    review.value = null
    timer.value = { mode: 'none' }
    startedAt.value = null
    clockHeld.value = false
    pausedElapsedMs = null
    paused = false
    timedOut.value = false
    elapsedSeconds.value = null
    finishing = false
    retryAction = null
  }

  function apply(response: PlayGroupSortResponse): void {
    title.value = response.title
    showAnswers.value = response.showAnswers
    version.value = response.version
    timer.value = response.timer
    groups.value = response.groups
    items.value = response.items
    assignments.value = response.items.map(() => null)
    picked.value = null
    startedAt.value = Date.now()
  }

  async function load(newSource?: PlaySource | null, initial?: PlayGroupSortResponse): Promise<void> {
    if (newSource !== undefined) source.value = newSource
    reset()
    const loadFrom = source.value
    if (!isPlaySourceValid(loadFrom)) {
      status.value = 'notFound'
      return
    }
    const runEpoch = epoch
    await run(async () => {
      const response = initial ?? (await playApi.get(loadFrom))
      if (runEpoch !== epoch) return
      if (response.type !== 'groupsort') throw new ApiError(NOT_FOUND_STATUS)
      apply(response)
    }, 'loading')
  }

  function buildAnswers() {
    return items.value.map((item, index) => ({
      item,
      groupIndex: assignments.value[index] ?? null,
    }))
  }

  async function finish(): Promise<void> {
    const runEpoch = epoch
    finishing = true
    try {
      const response = await groupSortPlayApi.finish(activeSource(), {
        version: version.value,
        answers: buildAnswers(),
      })
      if (runEpoch !== epoch) return
      elapsedSeconds.value = elapsedAtFinish()
      result.value = response.result
      review.value = response.review ?? null
      phase.value = 'result'
    } finally {
      if (runEpoch === epoch) finishing = false
    }
  }

  async function check(): Promise<void> {
    if (!canCheck.value) return
    await run(finish)
  }

  async function expire(): Promise<void> {
    if (phase.value === 'result' || timedOut.value || finishing) return
    timedOut.value = true
    picked.value = null
    await run(finish)
  }

  async function retry(): Promise<void> {
    if (busy.value) return
    const action = retryAction
    if (action === null) return load()
    await run(action)
  }

  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  function holdClock(): void {
    if (startedAt.value === null) return
    startedAt.value = null
    clockHeld.value = true
  }

  function elapsedAtFinish(): number | null {
    if (startedAt.value !== null) return Math.floor((Date.now() - startedAt.value) / MS_PER_SECOND)
    return pausedElapsedMs === null ? null : Math.floor(pausedElapsedMs / MS_PER_SECOND)
  }

  function pauseClock(): void {
    if (paused || phase.value === 'result') return
    paused = true
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    elapsedSeconds.value = Math.floor(pausedElapsedMs / MS_PER_SECOND)
    startedAt.value = null
  }

  function resumeClock(): void {
    if (!paused) return
    paused = false
    if (pausedElapsedMs === null) return
    if (phase.value !== 'result') {
      startedAt.value = Date.now() - pausedElapsedMs
      elapsedSeconds.value = null
    }
    pausedElapsedMs = null
  }

  function restartClock(): void {
    if (startedAt.value === null && !clockHeld.value) return
    if (paused) {
      pausedElapsedMs = 0
      clockHeld.value = false
      return
    }
    startedAt.value = Date.now()
    clockHeld.value = false
  }

  return {
    source,
    title,
    showAnswers,
    version,
    timer,
    groups,
    items,
    assignments,
    picked,
    phase,
    status,
    busy,
    result,
    review,
    startedAt,
    timedOut,
    elapsedSeconds,
    clockHeld,
    totalCount,
    pool,
    assignedCount,
    isComplete,
    isLocked,
    canCheck,
    itemsInGroup,
    pickItem,
    clearPick,
    placeItem,
    returnItem,
    apply,
    load,
    finish,
    check,
    expire,
    retry,
    holdClock,
    restartClock,
    pauseClock,
    resumeClock,
    dispose,
  }
})
