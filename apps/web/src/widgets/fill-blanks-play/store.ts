import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fillBlanksPlayApi, type PlayFillBlanksResponse } from '@/entities/fill-blanks'
import { playApi, type QuizResult } from '@/entities/quiz'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import type { FillBlanksReview, FillBlanksStatus, PlaceOutcome } from './types'

type FillBlanksPhase = 'play' | 'result'

const MS_PER_SECOND = 1000
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

// Прохождение живёт только во вкладке; ответы на сервере не хранятся.
// Слова в банке перемешивает сервер, сегменты текста идут в порядке учителя
export const useFillBlanksPlayStore = defineStore('fill-blanks-play', () => {
  // null — адрес не разобран (мусорный slug библиотеки): «не найдено» без запроса
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const segments = ref<string[]>([])
  const words = ref<string[]>([])
  // placements[i] — индекс слова в words, поставленного в пропуск i; null — пусто
  const placements = ref<(number | null)[]>([])
  // Слово, выбранное тапом или клавиатурой (запасной путь)
  const picked = ref<number | null>(null)
  const phase = ref<FillBlanksPhase>('play')
  const status = ref<FillBlanksStatus>('loading')
  const busy = ref(false)
  const result = ref<QuizResult | null>(null)
  const review = ref<FillBlanksReview | null>(null)
  // Метка Date.now() показа задания: отсчёт идёт по ней, а не по счётчику секунд
  const startedAt = ref<number | null>(null)
  const timedOut = ref(false)
  const elapsedSeconds = ref<number | null>(null)
  const clockHeld = ref(false)

  let retryAction: (() => Promise<void>) | null = null
  // Растёт при каждом старте: ответ запроса из прошлого прохождения уже не нужен
  let epoch = 0
  // «Проверить» уже отправлено: истечение времени его не заменяет и «Время вышло» не ставит
  let finishing = false
  let paused = false
  let pausedElapsedMs: number | null = null

  const pool = computed(() => words.value.map((_, index) => index).filter((index) => !placements.value.includes(index)))
  const blankCount = computed(() => words.value.length)
  const placedCount = computed(() => placements.value.filter((word) => word !== null).length)
  const isComplete = computed(() => words.value.length > 0 && pool.value.length === 0)
  const isLocked = computed(() => phase.value !== 'play' || busy.value || timedOut.value || status.value !== 'ready')
  const canCheck = computed(() => isComplete.value && !isLocked.value)

  function blankOf(wordIndex: number): number | null {
    const index = placements.value.indexOf(wordIndex)
    return index === -1 ? null : index
  }

  function pickWord(wordIndex: number): void {
    if (isLocked.value || words.value[wordIndex] === undefined) return
    picked.value = picked.value === wordIndex ? null : wordIndex
  }

  function clearPick(): void {
    picked.value = null
  }

  // Одно слово — максимум в одном пропуске: иначе сервер отклонит ответ. В занятом пропуске
  // старое слово возвращается в банк, обмена местами нет
  function placeWord(wordIndex: number, blankIndex: number): PlaceOutcome | null {
    if (isLocked.value || words.value[wordIndex] === undefined || blankIndex < 0 || blankIndex >= words.value.length) {
      return null
    }
    picked.value = null
    const from = blankOf(wordIndex)
    if (from === blankIndex) return null
    const replaced = placements.value[blankIndex] ?? null
    const next = [...placements.value]
    if (from !== null) next[from] = null
    next[blankIndex] = wordIndex
    placements.value = next
    return { replaced }
  }

  function moveBlankWord(fromBlank: number, toBlank: number): PlaceOutcome | null {
    const word = placements.value[fromBlank] ?? null
    if (word === null) return null
    return placeWord(word, toBlank)
  }

  function returnBlankWord(blankIndex: number): number | null {
    if (isLocked.value) return null
    const word = placements.value[blankIndex] ?? null
    if (word === null) return null
    placements.value = placements.value.map((value, index) => (index === blankIndex ? null : value))
    if (picked.value === word) picked.value = null
    return word
  }

  // Проверка и итог идут только после успешной загрузки, когда источник уже проверен в load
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

  // Сбой загрузки повторяется полным стартом (retryAction = null), сбой проверки — тем же запросом
  async function run(action: () => Promise<void>, pending: FillBlanksStatus = 'ready'): Promise<void> {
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
    segments.value = []
    words.value = []
    placements.value = []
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

  function apply(response: PlayFillBlanksResponse): void {
    title.value = response.title
    showAnswers.value = response.showAnswers
    version.value = response.version
    timer.value = response.timer
    segments.value = response.segments
    words.value = response.words
    placements.value = response.words.map(() => null)
    startedAt.value = Date.now()
  }

  // initial — ответ GET, уже полученный PlayPage: первый показ без второго запроса.
  // «Пройти ещё раз», повтор и смена версии загружают задание заново — сервер перемешивает слова снова
  async function load(newSource?: PlaySource | null, initial?: PlayFillBlanksResponse): Promise<void> {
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
      // По ссылке теперь другой тип задания — для этой игры его нет
      if (response.type !== 'fillblanks') throw new ApiError(NOT_FOUND_STATUS)
      apply(response)
    }, 'loading')
  }

  function answers(): (string | null)[] {
    return placements.value.map((word) => (word === null ? null : (words.value[word] ?? null)))
  }

  // Расстановка после проверки остаётся: из неё итог берёт «Ваш ответ»
  async function finish(): Promise<void> {
    const runEpoch = epoch
    finishing = true
    try {
      const response = await fillBlanksPlayApi.finish(activeSource(), { version: version.value, answers: answers() })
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

  // Пустые пропуски уходят как null — 0 баллов за них (ADR-0012)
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

  // Уход со страницы игры: следующий показ начинается с загрузки и снова получает интро и вылет (ADR-0015)
  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  // Вылет первого задания (тема интро) не съедает время: пока оно вылетает, таймер стоит на полном лимите,
  // отсчёт начинается с приземления (ADR-0015)
  function holdClock(): void {
    if (startedAt.value === null) return
    startedAt.value = null
    clockHeld.value = true
  }

  // Окно «Как играть» могли открыть, пока finish в полёте: тогда время берётся с момента паузы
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
    segments,
    words,
    placements,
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
    pool,
    blankCount,
    placedCount,
    isComplete,
    isLocked,
    canCheck,
    blankOf,
    pickWord,
    clearPick,
    placeWord,
    moveBlankWord,
    returnBlankWord,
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
