import { type ComputedRef, type Ref, onBeforeUnmount, onMounted, watch } from 'vue'
import { useOffscreenPause } from './useOffscreenPause'

const BLINK_MIN_DELAY_MS = 1800
const BLINK_RANDOM_DELAY_MS = 3200
const DOUBLE_BLINK_CHANCE = 0.25
const DOUBLE_BLINK_GAP_MS = 260
const HAPPY_MIN_DELAY_MS = 6500
const HAPPY_RANDOM_DELAY_MS = 5500
const HAPPY_DURATION_MS = 1500

interface UseNatEyesOptions {
  root: Ref<SVGSVGElement | null>
  eyesOpen: Ref<SVGGElement | null>
  blinkClass: string
  happyClass: string
  paused?: ComputedRef<boolean> | Ref<boolean>
}

export function useNatEyes({ root, eyesOpen, blinkClass, happyClass, paused }: UseNatEyesOptions) {
  const { isPaused: isOffscreen } = useOffscreenPause(root)

  let blinkTimer: ReturnType<typeof setTimeout> | undefined
  let doubleBlinkTimer: ReturnType<typeof setTimeout> | undefined
  let happyTimer: ReturnType<typeof setTimeout> | undefined
  let calmTimer: ReturnType<typeof setTimeout> | undefined
  let isReducedMotion = false
  let isMounted = false
  let isRunning = false

  function isEffectivelyPaused(): boolean {
    return isOffscreen.value || Boolean(paused?.value)
  }

  function restartClass(el: Element, className: string) {
    el.classList.remove(className)
    void el.getBoundingClientRect()
    el.classList.add(className)
  }

  function blink() {
    if (!eyesOpen.value) return
    restartClass(eyesOpen.value, blinkClass)
  }

  function scheduleBlink() {
    blinkTimer = setTimeout(() => {
      blink()
      if (Math.random() < DOUBLE_BLINK_CHANCE) {
        doubleBlinkTimer = setTimeout(blink, DOUBLE_BLINK_GAP_MS)
      }
      scheduleBlink()
    }, BLINK_MIN_DELAY_MS + Math.random() * BLINK_RANDOM_DELAY_MS)
  }

  function triggerHappy(durationMs = HAPPY_DURATION_MS) {
    if (!isMounted || isReducedMotion || !root.value) return
    clearTimeout(calmTimer)
    root.value.classList.add(happyClass)
    calmTimer = setTimeout(() => {
      root.value?.classList.remove(happyClass)
    }, durationMs)
  }

  function scheduleHappy() {
    happyTimer = setTimeout(() => {
      triggerHappy(HAPPY_DURATION_MS)
      scheduleHappy()
    }, HAPPY_MIN_DELAY_MS + Math.random() * HAPPY_RANDOM_DELAY_MS)
  }

  function clearTimers() {
    clearTimeout(blinkTimer)
    clearTimeout(doubleBlinkTimer)
    clearTimeout(happyTimer)
    clearTimeout(calmTimer)
    blinkTimer = undefined
    doubleBlinkTimer = undefined
    happyTimer = undefined
    calmTimer = undefined
  }

  function startAnimations() {
    if (!isMounted || isReducedMotion || isEffectivelyPaused() || isRunning) return
    isRunning = true
    scheduleBlink()
    scheduleHappy()
  }

  function stopAnimations() {
    clearTimers()
    isRunning = false
    root.value?.classList.remove(happyClass)
  }

  function syncPauseState() {
    if (isEffectivelyPaused()) stopAnimations()
    else startAnimations()
  }

  watch(isOffscreen, syncPauseState)
  if (paused) watch(paused, syncPauseState)

  onMounted(() => {
    isMounted = true
    isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    startAnimations()
  })

  onBeforeUnmount(stopAnimations)

  return { triggerHappy }
}
