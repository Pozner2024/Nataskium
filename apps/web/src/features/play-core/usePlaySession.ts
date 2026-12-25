import type { QuizTimer } from '@nataskium/shared/schemas'
import { computed, ref } from 'vue'
import { playApi, type QuizResult } from '@/entities/quiz'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import { usePlayClock } from './usePlayClock'
import type { PlaySteps } from './usePlaySteps'

const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

export type PlaySessionStatus = 'loading' | 'ready' | 'notFound' | 'changed' | 'failed'
type PlayResponse = Awaited<ReturnType<typeof playApi.get>>
type PlayMeta = { title: string; showAnswers: boolean; version: string; timer: QuizTimer }

type PlaySessionOptions<K extends PlayResponse['type'], F extends { result: QuizResult }> = {
  type: K
  // Заполняет поля игры и возвращает общие сведения о задании
  apply: (response: Extract<PlayResponse, { type: K }>) => PlayMeta
  resetGame: () => void
  isFinished: () => boolean
  finish: (source: PlaySource, version: string) => Promise<F>
  // Переводит игру в фазу итога
  showResult: (response: F) => void
  onExpire?: () => void
  steps?: PlaySteps
}

// Общий ход прохождения: загрузка, запросы к серверу, повтор, конец времени и пауза.
// Прохождение живёт только во вкладке; ответы на сервере не хранятся
export function usePlaySession<K extends PlayResponse['type'], F extends { result: QuizResult }>(options: PlaySessionOptions<K, F>) {
  const { isFinished, steps } = options
  // null — адрес не разобран (мусорный slug библиотеки): «не найдено» без запроса
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const status = ref<PlaySessionStatus>('loading')
  const busy = ref(false)
  const result = ref<QuizResult | null>(null)
  const timedOut = ref(false)
  const clock = usePlayClock(isFinished)
  let retryAction: (() => Promise<void>) | null = null
  // Растёт при каждом старте: ответ запроса из прошлого прохождения уже не нужен
  let epoch = 0
  // Последний запрос: expire ждёт его, чтобы finish не обогнал check
  let inflight: Promise<void> = Promise.resolve()
  // Обычный finish уже идёт: истечение времени его не заменяет и «Время вышло» не ставит
  let finishing = false
  let submittedElapsedSeconds: number | null = null

  const isIdle = computed(() => status.value === 'ready' && !busy.value && !timedOut.value && !isFinished())

  // Проверка и итог идут только после успешной загрузки, когда источник уже проверен в start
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

  // Сбой загрузки повторяется полным стартом (retryAction = null), остальные — тем же запросом
  async function execute(action: () => Promise<void>, pending: PlaySessionStatus): Promise<void> {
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

  function run(action: () => Promise<void>, pending: PlaySessionStatus = 'ready'): Promise<void> {
    inflight = execute(action, pending)
    return inflight
  }

  function reset(): void {
    epoch += 1
    steps?.reset()
    clock.reset()
    busy.value = false
    title.value = ''
    showAnswers.value = false
    version.value = ''
    timer.value = { mode: 'none' }
    result.value = null
    timedOut.value = false
    submittedElapsedSeconds = null
    finishing = false
    retryAction = null
    options.resetGame()
  }

  // initial — ответ GET, уже полученный PlayPage: первый показ без второго запроса.
  // «Пройти ещё раз», повтор и смена версии загружают задание заново (initial не передаётся)
  async function start(newSource?: PlaySource | null, initial?: PlayResponse): Promise<void> {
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
      if (response.type !== options.type) throw new ApiError(NOT_FOUND_STATUS)
      const meta = options.apply(response as Extract<PlayResponse, { type: K }>)
      title.value = meta.title
      showAnswers.value = meta.showAnswers
      version.value = meta.version
      timer.value = meta.timer
      clock.start()
    }, 'loading')
  }

  // Проверка одного ответа. Ответ сервера, пришедший после конца времени или нового старта, не применяется
  function check<R>(request: (source: PlaySource, version: string) => Promise<R>, onResponse: (response: R) => void): Promise<void> {
    const runEpoch = epoch
    return run(async () => {
      const response = await request(activeSource(), version.value)
      if (runEpoch !== epoch || timedOut.value) return
      onResponse(response)
    })
  }

  async function submitFinish(): Promise<void> {
    const runEpoch = epoch
    if (submittedElapsedSeconds === null) submittedElapsedSeconds = clock.elapsedNow()
    finishing = true
    try {
      const response = await options.finish(activeSource(), version.value)
      if (runEpoch !== epoch) return
      clock.elapsedSeconds.value = submittedElapsedSeconds
      result.value = response.result
      options.showResult(response)
    } finally {
      if (runEpoch === epoch) finishing = false
    }
  }

  function finish(): Promise<void> {
    return run(submitFinish)
  }

  // Незаполненные ответы уходят пустыми — 0 баллов за них (ADR 0012)
  async function expire(): Promise<void> {
    if (isFinished() || timedOut.value || finishing) return
    timedOut.value = true
    steps?.clear()
    options.onExpire?.()
    if (busy.value) {
      const runEpoch = epoch
      await inflight
      if (runEpoch !== epoch || isFinished()) return
    }
    await finish()
  }

  async function retry(): Promise<void> {
    if (busy.value) return
    if (status.value === 'failed' && timedOut.value && !isFinished()) return finish()
    if (retryAction === null) return start()
    await run(retryAction)
  }

  // Уход со страницы: отложенный переход и поздние ответы запросов больше не нужны;
  // следующий показ начинается с загрузки и снова получает интро и вылет (ADR 0015)
  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  function pauseClock(): void {
    if (isFinished()) return
    clock.pauseClock()
    steps?.pause()
  }

  function resumeClock(): void {
    clock.resumeClock()
    steps?.resume()
  }

  return {
    isIdle, start, check, finish,
    // Общие поля и действия, которые каждый стор игры отдаёт наружу
    store: {
      source, title, showAnswers, version, timer, status, busy, result, timedOut,
      startedAt: clock.startedAt, elapsedSeconds: clock.elapsedSeconds, clockHeld: clock.clockHeld,
      expire, retry, dispose, pauseClock, resumeClock,
      holdClock: clock.holdClock, restartClock: clock.restartClock,
    },
  }
}
