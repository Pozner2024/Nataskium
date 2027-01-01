import { onMounted, onUnmounted, ref, type Ref } from 'vue'

// С запасом: скрытое за экраном должно вернуться раньше, чем до него докрутят
const OFFSCREEN_MARGIN = '50%'

export function useOffscreenPause(target: Readonly<Ref<Element | null>>, margin = OFFSCREEN_MARGIN) {
  const isPaused = ref(false)
  // Тяжёлое содержимое можно не создавать, пока до него не докрутили
  const wasNear = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    if (!target.value) return
    observer = new IntersectionObserver((entries) => {
      // За один вызов может прийти несколько записей: верна последняя
      const entry = entries.at(-1)
      if (!entry) return
      isPaused.value = !entry.isIntersecting
      if (entry.isIntersecting) wasNear.value = true
    }, { rootMargin: margin })
    observer.observe(target.value)
  })

  onUnmounted(() => observer?.disconnect())

  return { isPaused, wasNear }
}
