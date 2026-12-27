// Режиссура: что в кадре в каждый момент интро. Часов здесь нет — время приходит снаружи
import { bakeEras, type Baked, type Layout } from './bake'
import { cameraAt, HALF_FOV_TAN, monumentsZ } from './camera'
import { createStage, type Frame } from './stage'
import { DIVE, ERAS, morphAt, PARTING, smooth, sweepOf } from './timing'

export { DURATION, HANDOFF_SECONDS } from './timing'
export type { Baked } from './bake'

const MOBILE_WIDTH = 600
const LOW_CORE_COUNT = 4
const WEAK_CORE_COUNT = 2
const GRAINS = { desktop: 320_000, mobile: 160_000, weak: 45_000 }
const PIXELS = { desktop: 1_500_000, mobile: 900_000, weak: 420_000 }
const MAX_PIXEL_RATIO = 2
// Меньше — и песок становится крупным, сооружения теряют форму
const LEAST_GRAINS = 36_000
const LOWEST_SCALE = 0.6
// Горловина позади камеры — часы больше не рисуются
const HOURGLASS_UNTIL = 0.72

type Tier = keyof typeof GRAINS

// Слабое устройство сразу получает облегчённую сцену: меньше песчинок и пикселей
export function pickTier(width: number, cores: number, memory = 8): Tier {
  if (cores <= WEAK_CORE_COUNT || memory <= 2) return 'weak'
  return width < MOBILE_WIDTH || cores <= LOW_CORE_COUNT ? 'mobile' : 'desktop'
}

export function deviceTier(width: number): Tier {
  return pickTier(width, navigator.hardwareConcurrency || LOW_CORE_COUNT, (navigator as Navigator & { deviceMemory?: number }).deviceMemory)
}

function pause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve))
}

// Воркера нет или он не запустился — null, тогда песок считается в основном потоке
function bakeInWorker(layout: Layout, signal: AbortSignal): Promise<Baked | null> {
  return new Promise((resolve) => {
    if (typeof Worker === 'undefined') return resolve(null)
    let worker: Worker
    try {
      worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      return resolve(null)
    }
    const finish = (baked: Baked | null) => {
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      resolve(baked)
    }
    const cancel = () => finish(null)
    signal.addEventListener('abort', cancel)
    worker.onmessage = ({ data }: MessageEvent<Baked>) => finish(data)
    worker.onerror = (event) => {
      event.preventDefault()
      finish(null)
    }
    worker.postMessage(layout)
  })
}

// Быстрый черновик, пока открыт стартовый экран: с ним интро готово почти сразу. signal — уход со страницы или пропуск
export async function prepareGrains(aspect: number, signal: AbortSignal): Promise<Baked | null> {
  const layout = { count: GRAINS.weak, aspect }
  const ready = await bakeInWorker(layout, signal)
  if (ready) return ready
  const work = bakeEras(layout)
  while (!signal.aborted) {
    const step = work.next()
    if (step.done) return step.value
    await pause()
  }
  return null
}

// Мелкий песок считается дольше и только в воркере; не успел до старта — заменит черновик по ходу интро
export async function refineGrains(tier: Tier, aspect: number, signal: AbortSignal): Promise<Baked | null> {
  if (tier === 'weak' || signal.aborted) return null
  return bakeInWorker({ count: GRAINS[tier], aspect }, signal)
}

export function frameAt(seconds: number, baked: Baked, aspect: number): Frame {
  const { index, progress } = morphAt(seconds)
  const z = monumentsZ(baked, aspect)
  const dive = smooth(DIVE.from, DIVE.to, seconds)
  const camera = cameraAt(seconds, baked, aspect)
  const parting = smooth(PARTING.from, PARTING.until, seconds)
  const flying = Math.sin(Math.PI * progress)
  return {
    from: ERAS[index]!,
    to: ERAS[index + 1]!,
    progress,
    seconds,
    parting,
    partingWidth: HALF_FOV_TAN * aspect * Math.abs(camera.eye[2] - z) * 1.25,
    fromZ: index === 0 ? 0 : z,
    toZ: z,
    hourglass: 1 - smooth(HOURGLASS_UNTIL - 0.12, HOURGLASS_UNTIL, dive),
    shadow: (1 - 0.55 * flying) * (1 - parting),
    camera,
    sweep: sweepOf(index),
  }
}

export function createRenderer(canvas: HTMLCanvasElement, draft: Baked, tier: Tier) {
  const stage = createStage(canvas, draft, tier === 'desktop')
  if (!stage) return null
  let baked = draft
  let finer: Baked | undefined
  let scale = 1
  let share = 1
  let isStale = true

  function fit() {
    isStale = false
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO, Math.sqrt(PIXELS[tier] / (width * height))) * scale
    const [w, h] = [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))]
    if (canvas.width === w && canvas.height === h) return
    canvas.width = w
    canvas.height = h
  }

  // Смена размера стирает холст, поэтому она ждёт отрисовки: иначе на экране мелькает чёрный кадр
  function resize() {
    isStale = true
  }

  // Пока песок лежит, форма у черновика и мелкого песка одна — подмена незаметна
  function sharpen(seconds: number) {
    if (!finer || share < 1 || seconds >= PARTING.from) return
    const { progress } = morphAt(seconds)
    if (progress > 0 && progress < 1) return
    baked = finer
    finer = undefined
    stage!.replace(baked)
  }

  return {
    resize,
    refine(next: Baked) {
      finer = next
    },
    draw(seconds: number) {
      if (isStale) fit()
      sharpen(seconds)
      stage.render(frameAt(seconds, baked, canvas.width / canvas.height), share)
    },
    // Устройство не успевает: меньше песчинок и пикселей, темп и длительность прежние
    reduceQuality() {
      share = Math.max(Math.min(1, LEAST_GRAINS / baked.count), share * 0.7)
      scale = Math.max(LOWEST_SCALE, scale * 0.85)
      resize()
    },
    dispose: stage.dispose,
  }
}
