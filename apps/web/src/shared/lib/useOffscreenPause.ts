import { onMounted, onUnmounted, ref, type Ref } from 'vue'

// С запасом: скрытое за экраном должно вернуться раньше, чем до него докрутят
const OFFSCREEN_MARGIN = '50%'

export function useOffscreenPause(target: Readonly<Ref<Element | null>>) {
  const isPaused = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    if (!target.value) return
    observer = new IntersectionObserver((entries) => {
      // За один вызов может прийти несколько записей: верна последняя
      const entry = entries.at(-1)
      if (entry) isPaused.value = !entry.isIntersecting
    }, { rootMargin: OFFSCREEN_MARGIN })
    observer.observe(target.value)
  })

  onUnmounted(() => observer?.disconnect())

  return { isPaused }
}
