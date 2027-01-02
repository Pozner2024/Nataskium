import { onMounted, onUnmounted, ref, type Ref } from 'vue'

// С запасом: скрытое за экраном должно вернуться раньше, чем до него докрутят
const OFFSCREEN_MARGIN = '50%'

type OffscreenPauseOptions = {
  margin?: string
  // Пока страница собирается, низ стоит близко к экрану и сразу уезжает: считать его близким, только если он задержался
  settleMs?: number
}

export function useOffscreenPause(target: Readonly<Ref<Element | null>>, { margin = OFFSCREEN_MARGIN, settleMs = 0 }: OffscreenPauseOptions = {}) {
  const isPaused = ref(false)
  // Тяжёлое содержимое можно не создавать, пока до него не докрутили
  const wasNear = ref(false)
  let observer: IntersectionObserver | undefined
  let settleTimer: ReturnType<typeof setTimeout> | undefined

  function markNear(): void {
    wasNear.value = true
  }

  onMounted(() => {
    if (!target.value) return
    observer = new IntersectionObserver((entries) => {
      // За один вызов может прийти несколько записей: верна последняя
      const entry = entries.at(-1)
      if (!entry) return
      isPaused.value = !entry.isIntersecting
      clearTimeout(settleTimer)
      if (!entry.isIntersecting) return
      if (settleMs === 0 || window.scrollY > 0) markNear()
      else settleTimer = setTimeout(markNear, settleMs)
    }, { rootMargin: margin })
    observer.observe(target.value)
  })

  onUnmounted(() => {
    clearTimeout(settleTimer)
    observer?.disconnect()
  })

  return { isPaused, wasNear }
}
