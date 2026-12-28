// Расчёт песка в воркерах, пока открыт стартовый экран
import type { Task } from './grains.worker'
import type { LightQuality, Shot } from './light'
import { MONUMENTS } from './shapes'

export type Tier = 'desktop' | 'mobile' | 'weak'
type Quality = { grains: number; light: LightQuality; pixels: number; sandWidth: number }

const MOBILE_WIDTH = 600
const LOW_CORES = 4
const WEAK_CORES = 2
const WEAK_MEMORY = 2
const MAX_WORKERS = 4

export const QUALITY: Record<Tier, Quality> = {
  desktop: { grains: 360_000, light: { width: 1152, height: 648, sun: 6, sky: 32, sunMap: 1024, skyMap: 256 }, pixels: 2_100_000, sandWidth: 1200 },
  mobile: { grains: 150_000, light: { width: 896, height: 504, sun: 5, sky: 24, sunMap: 768, skyMap: 192 }, pixels: 1_000_000, sandWidth: 640 },
  weak: { grains: 80_000, light: { width: 640, height: 360, sun: 4, sky: 20, sunMap: 512, skyMap: 128 }, pixels: 560_000, sandWidth: 520 },
}

export function pickTier(width: number, cores: number, memory = 8): Tier {
  if (cores <= WEAK_CORES || memory <= WEAK_MEMORY) return 'weak'
  return width < MOBILE_WIDTH || cores <= LOW_CORES ? 'mobile' : 'desktop'
}

export function deviceTier(): Tier {
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & { deviceMemory?: number }
  return pickTier(Math.min(window.innerWidth, window.innerHeight), hardwareConcurrency || LOW_CORES, deviceMemory)
}

// Задачи разбирают несколько воркеров; отмена или ошибка закрывает всех сразу
function createPool(size: number, signal: AbortSignal) {
  const idle: Worker[] = []
  const all: Worker[] = []
  const queue: ((worker: Worker) => void)[] = []
  const waiting = new Set<(reason: Error) => void>()
  let failure: Error | undefined

  function close(reason: Error) {
    if (failure) return
    failure = reason
    all.forEach((worker) => worker.terminate())
    waiting.forEach((reject) => reject(reason))
    waiting.clear()
    queue.length = 0
    signal.removeEventListener('abort', cancel)
  }
  const cancel = () => close(new Error('Расчёт песка отменён'))
  signal.addEventListener('abort', cancel)

  function spawn(): Worker {
    const worker = new Worker(new URL('./grains.worker.ts', import.meta.url), { type: 'module' })
    all.push(worker)
    return worker
  }

  function pump() {
    while (!failure && queue.length) {
      const worker = idle.pop() ?? (all.length < size ? spawn() : undefined)
      if (!worker) return
      queue.shift()!(worker)
    }
  }

  function run<T>(task: Task): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (failure) return reject(failure)
      waiting.add(reject)
      const start = (worker: Worker) => {
        worker.onmessage = ({ data }: MessageEvent<T>) => {
          waiting.delete(reject)
          idle.push(worker)
          resolve(data)
          // Не сразу: сначала готовый снимок поставит в очередь свой маршрут
          setTimeout(pump)
        }
        worker.onerror = (event) => {
          event.preventDefault()
          close(new Error('Воркер песка не запустился'))
        }
        worker.postMessage(task)
      }
      // Маршрут важнее снимка следующей постройки: с первым начинается интро
      if (task.kind === 'route') queue.unshift(start)
      else queue.push(start)
      pump()
    })
  }
  return { run, close: () => close(new Error('Расчёт песка закончен')) }
}

// Маршруты отдаются по мере готовности: первый нужен к началу интро, остальные — по ходу
export function prepareRoutes(tier: Tier, signal: AbortSignal): Promise<ArrayBuffer>[] {
  const { grains, light } = QUALITY[tier]
  const cores = navigator.hardwareConcurrency || LOW_CORES
  if (signal.aborted) return [Promise.reject(new Error('Расчёт песка отменён'))]
  const pool = createPool(Math.min(MAX_WORKERS, Math.max(1, cores - 1)), signal)
  const shots = MONUMENTS.map((monument) => pool.run<Shot>({ kind: 'shot', monument, quality: light }))
  const routes = shots.slice(1).map(async (next, index) => {
    const [from, to] = await Promise.all([shots[index]!, next])
    return pool.run<ArrayBuffer>({ kind: 'route', from, to, count: grains, seed: index + 5 })
  })
  void Promise.allSettled(routes).then(pool.close)
  return routes
}
