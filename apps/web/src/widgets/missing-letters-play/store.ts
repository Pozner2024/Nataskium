import type {
  MissingLettersAnswerMode,
  MissingLettersFormat,
  QuizTimer,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  missingLettersPlayApi,
  type PlayMissingLettersFinishResponse,
  type PlayMissingLettersResponse,
  type PlayMissingLettersWordItem,
} from '@/entities/missing-letters'
import { playApi, type QuizResult } from '@/entities/quiz'
import { buildQuestionOrder, mapOriginalToDisplay } from '@/features/play-session'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import type {
  MissingLettersPlayPhase,
  MissingLettersPlayStatus,
  WordCheckState,
  WordReviewItem,
} from './types'

type FlatReview = NonNullable<PlayMissingLettersFinishResponse['review']>

const MS_PER_SECOND = 1000
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
export const CORRECT_ADVANCE_MS = 1150
export const SILENT_ADVANCE_MS = 350
export const RESUME_ADVANCE_MS = 450

export const useMissingLettersPlayStore = defineStore('missing-letters-play', () => {
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const format = ref<MissingLettersFormat>('words')
  const answerMode = ref<MissingLettersAnswerMode>('choices')

  // Состояние формата «Список слов»
  const originalWords = ref<PlayMissingLettersWordItem[]>([])
  const words = ref<PlayMissingLettersWordItem[]>([])
  const wordOrder = ref<number[]>([])
  const wordAnswers = ref<string[][]>([])
  const wordChecked = ref<(WordCheckState | null)[]>([])
  const current = ref(0)
  const viewing = ref(0)

  // Состояние формата «Связный текст»
  const textSegments = ref<string[]>([])
  const textChoices = ref<string[][] | null>(null)
  const textAnswers = ref<string[]>([])

  const phase = ref<MissingLettersPlayPhase>('playing')
  const status = ref<MissingLettersPlayStatus>('loading')
  const busy = ref(false)
  const advancing = ref(false)
  const result = ref<QuizResult | null>(null)
  const wordReview = ref<WordReviewItem[] | null>(null)
  const textReview = ref<FlatReview | null>(null)

  const startedAt = ref<number | null>(null)
  const timedOut = ref(false)
  const elapsedSeconds = ref<number | null>(null)

  let retryAction: (() => Promise<void>) | null = null
  let epoch = 0
  let inflight: Promise<void> = Promise.resolve()
  let finishing = false
  let advanceTimer: ReturnType<typeof setTimeout> | null = null
  let advanceHeld = false

  const currentWord = computed(() => words.value[viewing.value] ?? null)
  const currentWordAnswers = computed(() => wordAnswers.value[viewing.value] ?? [])
  const currentCheckState = computed(() => wordChecked.value[viewing.value] ?? null)
  const isLastWord = computed(() => current.value === words.value.length - 1)

  const canAnswerCurrentWord = computed(
    () =>
      format.value === 'words' &&
      phase.value === 'playing' &&
      currentWord.value !== null &&
      viewing.value === current.value &&
      currentCheckState.value === null &&
      !busy.value &&
      !advancing.value &&
      !timedOut.value &&
      status.value === 'ready',
  )

  const canAdvanceWord = computed(
    () =>
      format.value === 'words' &&
      phase.value === 'playing' &&
      viewing.value === current.value &&
      currentCheckState.value !== null &&
      !busy.value &&
      !advancing.value &&
      !timedOut.value &&
      status.value === 'ready',
  )

  const canNavigate = computed(
    () =>
      format.value === 'words' &&
      phase.value === 'playing' &&
      !busy.value &&
      !advancing.value &&
      !timedOut.value &&
      status.value === 'ready',
  )
  const canPrev = computed(() => canNavigate.value && viewing.value > 0)
  const canForward = computed(() => canNavigate.value && viewing.value < current.value)

  const canAnswerText = computed(
    () =>
      format.value === 'text' &&
      phase.value === 'playing' &&
      !busy.value &&
      !timedOut.value &&
      status.value === 'ready',
  )

  const filledTextGapsCount = computed(() => textAnswers.value.filter((item) => item.trim().length > 0).length)
  const totalTextGapsCount = computed(() => Math.max(0, textSegments.value.length - 1))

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

  async function execute(action: () => Promise<void>, pending: MissingLettersPlayStatus = 'ready'): Promise<void> {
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

  function run(action: () => Promise<void>, pending: MissingLettersPlayStatus = 'ready'): Promise<void> {
    const task = execute(action, pending)
    inflight = task
    return task
  }

  const clockHeld = ref(false)
  let paused = false
  let pausedElapsedMs: number | null = null

  function clearAdvance(): void {
    if (advanceTimer !== null) clearTimeout(advanceTimer)
    advanceTimer = null
    advanceHeld = false
    advancing.value = false
  }

  function advanceNow(): void {
    advanceTimer = null
    advancing.value = false
    if (isLastWord.value) {
      void run(finish)
      return
    }
    current.value += 1
    viewing.value = current.value
  }

  function scheduleAdvance(delayMs: number): void {
    advancing.value = true
    if (paused) {
      advanceHeld = true
      return
    }
    advanceTimer = setTimeout(advanceNow, delayMs)
  }

  function holdAdvance(): void {
    if (advanceTimer === null) return
    clearTimeout(advanceTimer)
    advanceTimer = null
    advanceHeld = true
  }

  function releaseAdvance(): void {
    if (!advanceHeld) return
    advanceHeld = false
    scheduleAdvance(RESUME_ADVANCE_MS)
  }

  function reset(): void {
    epoch += 1
    clearAdvance()
    busy.value = false
    title.value = ''
    showAnswers.value = false
    version.value = ''
    timer.value = { mode: 'none' }
    format.value = 'words'
    answerMode.value = 'choices'
    originalWords.value = []
    words.value = []
    wordOrder.value = []
    wordAnswers.value = []
    wordChecked.value = []
    current.value = 0
    viewing.value = 0
    textSegments.value = []
    textChoices.value = null
    textAnswers.value = []
    phase.value = 'playing'
    result.value = null
    wordReview.value = null
    textReview.value = null
    startedAt.value = null
    clockHeld.value = false
    pausedElapsedMs = null
    paused = false
    timedOut.value = false
    elapsedSeconds.value = null
    finishing = false
    retryAction = null
  }

  async function start(newSource?: PlaySource | null, initial?: PlayMissingLettersResponse): Promise<void> {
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
      if (response.type !== 'missingletters') throw new ApiError(NOT_FOUND_STATUS)
      title.value = response.title
      showAnswers.value = response.showAnswers
      version.value = response.version
      timer.value = response.timer
      answerMode.value = response.answerMode
      format.value = response.content.format

      if (response.content.format === 'words') {
        originalWords.value = response.content.items
        const order = buildQuestionOrder(response.content.items.length, Boolean(response.shuffleQuestions))
        wordOrder.value = order
        words.value = mapOriginalToDisplay(response.content.items, order)
        wordAnswers.value = words.value.map((item) => Array.from({ length: item.segments.length - 1 }, () => ''))
        wordChecked.value = words.value.map(() => null)
      } else {
        textSegments.value = response.content.segments
        textChoices.value = response.content.choices ?? null
        textAnswers.value = Array.from({ length: response.content.segments.length - 1 }, () => '')
      }

      startedAt.value = Date.now()
    }, 'loading')
  }

  function setWordGapAnswer(gapIndex: number, value: string): void {
    if (!canAnswerCurrentWord.value) return
    const list = wordAnswers.value[current.value]
    if (!list || gapIndex < 0 || gapIndex >= list.length) return
    list[gapIndex] = value
  }

  function setTextGapAnswer(gapIndex: number, value: string): void {
    if (!canAnswerText.value) return
    if (gapIndex < 0 || gapIndex >= textAnswers.value.length) return
    textAnswers.value[gapIndex] = value
  }

  function buildServerAnswers(): (string | null)[] {
    if (format.value === 'text') {
      return textAnswers.value.map((value) => {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      })
    }

    const byOriginalIndex: (string | null)[][] = originalWords.value.map((item) =>
      Array.from({ length: item.segments.length - 1 }, () => null),
    )

    wordOrder.value.forEach((originalIndex, displayIndex) => {
      const answers = wordAnswers.value[displayIndex] ?? []
      byOriginalIndex[originalIndex] = answers.map((value) => {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      })
    })

    return byOriginalIndex.flat()
  }

  function buildWordReview(flat: FlatReview): WordReviewItem[] {
    const byOriginal: { results: boolean[]; correctAnswers: string[] }[] = []
    let cursor = 0
    for (const item of originalWords.value) {
      const gapCount = item.segments.length - 1
      byOriginal.push({
        results: flat.results.slice(cursor, cursor + gapCount),
        correctAnswers: flat.correctAnswers.slice(cursor, cursor + gapCount),
      })
      cursor += gapCount
    }

    return wordOrder.value.map((originalIndex, displayIndex) => {
      const displayWord = words.value[displayIndex]!
      const origReview = byOriginal[originalIndex] ?? { results: [], correctAnswers: [] }
      const student = (wordAnswers.value[displayIndex] ?? []).map((value) => {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      })
      return {
        segments: displayWord.segments,
        hint: displayWord.hint,
        studentAnswers: student,
        results: origReview.results,
        correctAnswers: origReview.correctAnswers,
      }
    })
  }

  async function finish(): Promise<void> {
    const runEpoch = epoch
    finishing = true
    try {
      const response = await missingLettersPlayApi.finish(activeSource(), {
        version: version.value,
        answers: buildServerAnswers(),
      })
      if (runEpoch !== epoch) return
      elapsedSeconds.value = elapsedAtFinish()
      result.value = response.result
      if (response.review) {
        if (format.value === 'words') {
          wordReview.value = buildWordReview(response.review)
          textReview.value = null
        } else {
          textReview.value = response.review
          wordReview.value = null
        }
      } else {
        wordReview.value = null
        textReview.value = null
      }
      phase.value = 'result'
    } finally {
      if (runEpoch === epoch) finishing = false
    }
  }

  async function submitWord(): Promise<void> {
    if (!canAnswerCurrentWord.value) return
    const index = current.value
    const rawAnswers = wordAnswers.value[index] ?? []
    const trimmed = rawAnswers.map((item) => item.trim())
    if (trimmed.some((item) => item.length === 0)) return

    wordAnswers.value[index] = trimmed

    if (!showAnswers.value) {
      scheduleAdvance(SILENT_ADVANCE_MS)
      return
    }

    const runEpoch = epoch
    await run(async () => {
      const originalIndex = wordOrder.value[index] ?? index
      const response = await missingLettersPlayApi.check(activeSource(), {
        version: version.value,
        itemIndex: originalIndex,
        answers: trimmed,
      })
      if (runEpoch !== epoch || timedOut.value) return
      wordChecked.value = wordChecked.value.map((existing, position) => (position === index ? response : existing))
      if (response.results.every(Boolean)) {
        scheduleAdvance(CORRECT_ADVANCE_MS)
      }
    })
  }

  async function advanceWord(): Promise<void> {
    if (!canAdvanceWord.value) return
    if (isLastWord.value) {
      await run(finish)
      return
    }
    current.value += 1
    viewing.value = current.value
  }

  async function submitText(): Promise<void> {
    if (!canAnswerText.value) return
    if (textAnswers.value.some((item) => item.trim().length === 0)) return
    await run(finish)
  }

  function prev(): void {
    if (canPrev.value) viewing.value -= 1
  }

  function forward(): void {
    if (canForward.value) viewing.value += 1
  }

  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  async function expire(): Promise<void> {
    if (phase.value === 'result' || timedOut.value || finishing) return
    timedOut.value = true
    clearAdvance()
    const runEpoch = epoch
    await inflight
    if (runEpoch !== epoch || (phase.value as MissingLettersPlayPhase) === 'result') return
    await run(finish)
  }

  async function retry(): Promise<void> {
    if (busy.value) return
    if (timedOut.value && phase.value !== 'result') return run(finish)
    const action = retryAction
    if (action === null) return start()
    await run(action)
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
    holdAdvance()
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    elapsedSeconds.value = Math.floor(pausedElapsedMs / MS_PER_SECOND)
    startedAt.value = null
  }

  function resumeClock(): void {
    if (!paused) return
    paused = false
    releaseAdvance()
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
    timer,
    format,
    answerMode,
    words,
    wordAnswers,
    wordChecked,
    current,
    viewing,
    currentWord,
    currentWordAnswers,
    currentCheckState,
    isLastWord,
    canAnswerCurrentWord,
    canAdvanceWord,
    canPrev,
    canForward,
    textSegments,
    textChoices,
    textAnswers,
    canAnswerText,
    filledTextGapsCount,
    totalTextGapsCount,
    phase,
    status,
    busy,
    advancing,
    result,
    wordReview,
    textReview,
    startedAt,
    timedOut,
    elapsedSeconds,
    start,
    setWordGapAnswer,
    setTextGapAnswer,
    submitWord,
    advanceWord,
    submitText,
    prev,
    forward,
    expire,
    retry,
    dispose,
    holdClock,
    restartClock,
    pauseClock,
    resumeClock,
  }
})
