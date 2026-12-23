import { computed, ref } from 'vue'

type PlayStepsOptions = {
  count: () => number
  // Игра готова принимать действия: загружена, не ждёт сервер и не закончена
  isIdle: () => boolean
  finish: () => Promise<void>
  // Сколько подсветка ответа ещё видна после закрытия окна «Как играть»
  resumeDelayMs: number
  onStep?: () => void
}

// Прохождение по одному вопросу. current — первый неотвеченный, viewing — просматриваемый (может быть раньше current)
export function usePlaySteps({ count, isIdle, finish, resumeDelayMs, onStep }: PlayStepsOptions) {
  const current = ref(0)
  const viewing = ref(0)
  // Ответ принят, идёт пауза до автоперехода
  const advancing = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null
  let paused = false
  // Окно «Как играть» открыли во время подсветки ответа: переход ждёт закрытия окна, ответ под окном не сменится
  let held = false

  const isLast = computed(() => current.value === count() - 1)
  const canNavigate = computed(() => isIdle() && !advancing.value)
  const canAct = computed(() => canNavigate.value && viewing.value === current.value && current.value < count())
  const canPrev = computed(() => canNavigate.value && viewing.value > 0)
  const canForward = computed(() => canNavigate.value && viewing.value < current.value)

  function stopTimer(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function clear(): void {
    stopTimer()
    held = false
    advancing.value = false
  }

  function reset(): void {
    clear()
    paused = false
    current.value = 0
    viewing.value = 0
  }

  async function next(): Promise<void> {
    if (isLast.value) return finish()
    current.value += 1
    viewing.value = current.value
    onStep?.()
  }

  function schedule(delayMs: number): void {
    advancing.value = true
    if (paused) {
      held = true
      return
    }
    timer = setTimeout(() => {
      clear()
      void next()
    }, delayMs)
  }

  function pause(): void {
    paused = true
    if (timer === null) return
    stopTimer()
    held = true
  }

  function resume(): void {
    paused = false
    if (!held) return
    held = false
    schedule(resumeDelayMs)
  }

  function prev(): void {
    if (canPrev.value) viewing.value -= 1
  }

  function forward(): void {
    if (canForward.value) viewing.value += 1
  }

  return { current, viewing, advancing, isLast, canAct, canPrev, canForward, clear, reset, next, schedule, pause, resume, prev, forward }
}

export type PlaySteps = ReturnType<typeof usePlaySteps>
