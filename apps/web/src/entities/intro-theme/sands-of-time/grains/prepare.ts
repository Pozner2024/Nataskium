// Расчёт песка в воркерах, пока открыт стартовый экран
import type { Task } from './grains.worker'
import type { FilmSize, Shot } from './film'
import { loadPhoto } from './photo'
import { MONUMENTS, type Monument } from './shapes'
import { hasWeakGraphics } from '../../stage/weakGraphics'

export type Tier = 'desktop' | 'mobile' | 'weak'
type Quality = { grains: number; film: FilmSize; pixels: number; sandWidth: number }

const MOBILE_WIDTH = 600
const LOW_CORES = 4
const WEAK_CORES = 2
const WEAK_MEMORY = 2
const MAX_WORKERS = 4

export const QUALITY: Record<Tier, Quality> = {
  desktop: { grains: 360_000, film: { width: 1152, height: 648 }, pixels: 2_100_000, sandWidth: 1200 },
  mobile: { grains: 150_000, film: { width: 896, height: 504 }, pixels: 1_000_000, sandWidth: 640 },
  weak: { grains: 60_000, film: { width: 640, height: 360 }, pixels: 420_000, sandWidth: 440 },
}

export function pickTier(width: number, cores: number, memory = 8): Tier {
  if (cores <= WEAK_CORES || memory <= WEAK_MEMORY) return 'weak'
  return width < MOBILE_WIDTH || cores <= LOW_CORES ? 'mobile' : 'desktop'
}

export function deviceTier(): Tier {
  if (hasWeakGraphics()) return 'weak'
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

  function run<T>(task: Task, transfer: Transferable[] = []): Promise<T> {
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
        worker.postMessage(task, transfer)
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
  const { grains, film } = QUALITY[tier]
  const cores = navigator.hardwareConcurrency || LOW_CORES
  if (signal.aborted) return [Promise.reject(new Error('Расчёт песка отменён'))]
  const pool = createPool(Math.min(MAX_WORKERS, Math.max(1, cores - 1)), signal)
  const photos = MONUMENTS.map((monument) => loadPhoto(monument, film))
  photos.forEach((photo) => photo.catch(() => {}))
  const expose = async (monument: Monument, index: number) => {
    // По порядку показа, а не загрузки: интро ждёт только первую пару построек
    const photo = (await Promise.all(photos.slice(0, index + 1)))[index]!
    return pool.run<Shot>({ kind: 'shot', monument, size: film, photo }, [photo.data.buffer])
  }
  const shots = MONUMENTS.map(expose)
  const routes = shots.slice(1).map(async (next, index) => {
    const [from, to] = await Promise.all([shots[index]!, next])
    return pool.run<ArrayBuffer>({ kind: 'route', from, to, count: grains, seed: index + 5 })
  })
  void Promise.allSettled(routes).then(pool.close)
  return routes
}
