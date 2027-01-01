// Показ интро на WebGL: подготовка под обложкой, старт, пропуск и освобождение. После показа — неподвижный фон
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { IntroSound } from '../types'
import { createConductor, type Scene } from './conductor'
import { hasGraphics } from './device'
import { isWeakView } from './weakGraphics'

export type IntroScene = Scene & { view: HTMLCanvasElement; dispose: () => void }
type IntroStage = { scene: IntroScene; conductor: ReturnType<typeof createConductor> }

type Options = {
  duration: number
  // Сцена тяжела для недорогих телефонов: там она сразу начинается в лёгком виде
  isHeavy?: boolean
  sound: () => IntroSound | null
  active: () => boolean
  load: (signal: AbortSignal) => Promise<IntroScene>
  onClean: () => void
}

// Сцена не готова — ждём не дольше, затем задание начинается без интро
const LOAD_MS = 6000
const END_TOLERANCE_MS = 100
// Карточка успевает появиться к последнему кадру
const HANDOFF_LEAD_SECONDS = 0.75

function isReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function useIntroStage({ duration, isHeavy = false, sound, active, load, onClean }: Options) {
  const phase = ref<'cover' | 'playing' | 'still'>('cover')
  const isAnimated = ref(false)
  // Первый кадр уже на холсте: обложка может уйти, не дожидаясь «Начать»
  const isReady = ref(false)
  // Момент окончания по performance.now(): к нему появляется карточка
  const endsAt = ref<number>()
  const preparation = new AbortController()
  let loading: Promise<IntroStage> | undefined
  let stage: IntroStage | undefined
  let observer: ResizeObserver | undefined
  let settle: (() => void) | undefined
  let isStarting = false
  let timeout = 0

  async function loadStage() {
    const scene = await load(preparation.signal)
    if (preparation.signal.aborted) {
      scene.dispose()
      preparation.signal.throwIfAborted()
    }
    stage = { scene, conductor: createConductor(scene, scene.view, 0, isHeavy && isWeakView(scene.view)) }
    stage.conductor.draw(0)
    isReady.value = true
    observeSize(stage)
    return stage
  }

  function observeSize({ scene, conductor }: IntroStage) {
    if (typeof ResizeObserver === 'undefined') return
    let width = scene.view.clientWidth
    let height = scene.view.clientHeight
    let dpr = window.devicePixelRatio
    observer = new ResizeObserver((entries) => {
      try {
        const nextWidth = scene.view.clientWidth
        const nextHeight = scene.view.clientHeight
        const nextDpr = window.devicePixelRatio
        // Первая нотификация наблюдателя может повторять только что нарисованный размер.
        if (entries?.some(entry => entry.target === scene.view) && nextWidth === width && nextHeight === height && nextDpr === dpr) return
        width = nextWidth
        height = nextHeight
        dpr = nextDpr
        conductor.resize()
        if (phase.value === 'cover') conductor.draw(0)
      } catch {
        onContextLost()
      }
    })
    observer.observe(scene.view)
  }

  function prepare() {
    isAnimated.value = true
    loading = loadStage()
    // Ошибку увидит begin; до старта ждать некому
    loading.catch(() => {})
  }

  function release() {
    preparation.abort()
    clearTimeout(timeout)
    isReady.value = false
    observer?.disconnect()
    stage?.conductor.stop()
    stage?.scene.dispose()
    loading = stage = observer = undefined
  }

  function handoff() {
    settle?.()
    settle = undefined
  }

  function finish() {
    if (phase.value === 'still') return
    if (phase.value === 'playing') sound()?.stop()
    phase.value = 'still'
    endsAt.value = undefined
    release()
    handoff()
    onClean()
  }

  function run({ conductor }: IntroStage) {
    phase.value = 'playing'
    sound()?.playIntro?.()
    clearTimeout(timeout)
    timeout = window.setTimeout(finish, duration * 1000 + END_TOLERANCE_MS)
    const started = conductor.run(duration, (seconds) => {
      if (seconds >= duration - HANDOFF_LEAD_SECONDS) handoff()
    }, finish, finish)
    endsAt.value = started + duration * 1000
  }

  async function begin() {
    try {
      const ready = await loading
      if (phase.value !== 'cover') return
      if (!ready || document.hidden) return finish()
      run(ready)
    } catch {
      finish()
    }
  }

  function play() {
    if (isStarting || phase.value !== 'cover') return
    if (!isAnimated.value || isReducedMotion() || document.hidden) return finish()
    return new Promise<void>((resolve) => {
      settle = resolve
      isStarting = true
      timeout = window.setTimeout(finish, LOAD_MS)
      void begin()
    })
  }

  // Видеокарта пропала, пока открыт стартовый экран: обложка возвращается, а «Начать» откроет задание без интро
  function onContextLost() {
    if (phase.value !== 'cover' || isStarting) return finish()
    release()
    isAnimated.value = false
  }

  function skipIfHidden() {
    if (document.hidden && (isStarting || phase.value === 'playing')) finish()
  }

  // active меняется и при открытии правил, поэтому важен только до старта
  watch(active, (ready) => {
    if (ready && phase.value === 'cover' && !isStarting) finish()
  }, { immediate: true })
  onMounted(() => {
    document.addEventListener('visibilitychange', skipIfHidden)
    if (phase.value === 'cover' && !isReducedMotion() && hasGraphics()) prepare()
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', skipIfHidden)
    finish()
  })

  return { phase, isAnimated, isReady, endsAt, play, skip: finish, onContextLost }
}
