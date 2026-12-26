import { ref } from 'vue'

const MS_PER_SECOND = 1000

function toSeconds(ms: number): number {
  return Math.max(0, Math.floor(ms / MS_PER_SECOND))
}

// Часы прохождения. Отсчёт идёт по метке Date.now(), а не по счётчику секунд.
// isStopped — игра закончена или доигрывает победу: пауза и её снятие время уже не меняют
export function usePlayClock(isStopped: () => boolean) {
  const startedAt = ref<number | null>(null)
  const elapsedSeconds = ref<number | null>(null)
  const clockHeld = ref(false)
  let paused = false
  let pausedElapsedMs: number | null = null

  function clearPause(): void {
    paused = false
    pausedElapsedMs = null
  }

  function reset(): void {
    startedAt.value = null
    elapsedSeconds.value = null
    clockHeld.value = false
    clearPause()
  }

  // Окно «Как играть» могли открыть, пока задание загружалось: тогда отсчёт начнётся после его закрытия
  function start(): void {
    const wasPaused = paused
    reset()
    if (wasPaused) {
      paused = true
      pausedElapsedMs = 0
      return
    }
    startedAt.value = Date.now()
  }

  // Окно «Как играть» могли открыть, пока запрос в полёте: тогда время берётся с момента паузы
  function elapsedNow(): number | null {
    if (startedAt.value !== null) return toSeconds(Date.now() - startedAt.value)
    return pausedElapsedMs === null ? null : toSeconds(pausedElapsedMs)
  }

  // Уже остановленные часы не меняются
  function stop(): void {
    elapsedSeconds.value = elapsedNow() ?? elapsedSeconds.value
    startedAt.value = null
    clearPause()
  }

  function stopAt(seconds: number): void {
    elapsedSeconds.value = seconds
    startedAt.value = null
    clearPause()
  }

  // Вылет первого задания (тема интро) не съедает время: пока оно вылетает, таймер стоит на полном лимите,
  // отсчёт начинается с приземления (ADR 0015)
  function holdClock(): void {
    if (startedAt.value === null && pausedElapsedMs === null) return
    startedAt.value = null
    pausedElapsedMs = null
    clockHeld.value = true
  }

  function restartClock(): void {
    if (startedAt.value === null && !clockHeld.value) return
    clockHeld.value = false
    if (paused) {
      pausedElapsedMs = 0
      return
    }
    startedAt.value = Date.now()
  }

  // Пауза на время окна «Как играть»: прошедшее время замирает, после паузы отсчёт продолжается с него.
  // Окно могут открыть и во время вылета вопроса: тогда отсчёт начнётся только после закрытия
  function pauseClock(): void {
    if (paused || isStopped()) return
    paused = true
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    elapsedSeconds.value = toSeconds(pausedElapsedMs)
    startedAt.value = null
  }

  function resumeClock(): void {
    if (!paused) return
    if (pausedElapsedMs !== null && !isStopped()) {
      startedAt.value = Date.now() - pausedElapsedMs
      elapsedSeconds.value = null
    }
    clearPause()
  }

  return {
    startedAt, elapsedSeconds, clockHeld,
    reset, start, stop, stopAt, elapsedNow, holdClock, restartClock, pauseClock, resumeClock,
  }
}
