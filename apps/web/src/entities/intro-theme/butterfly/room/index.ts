// Геометрия класса: 181 тысяча вершин и 429 тысяч индексов, поэтому расчёт идёт в воркере, пока открыт стартовый экран
import type { Room } from './mesh'
import modelsUrl from './models.bin?url'

export type { Group, Room } from './mesh'

function buildInWorker(models: ArrayBuffer, signal: AbortSignal): Promise<Room> {
  const worker = new Worker(new URL('./room.worker.ts', import.meta.url), { type: 'module' })
  let cancel = () => {}
  return new Promise<Room>((resolve, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: MessageEvent<Room>) => resolve(data)
    worker.onerror = (event) => {
      event.preventDefault()
      reject(new Error('Воркер класса не запустился'))
    }
    worker.postMessage(models, [models])
  }).finally(() => {
    worker.terminate()
    signal.removeEventListener('abort', cancel)
  })
}

// Модели загружает страница: в воркере Nuxt не знает адреса папки сборки
export async function prepareRoom(signal: AbortSignal): Promise<Room> {
  const response = await fetch(modelsUrl, { signal })
  if (!response.ok) throw new Error('Модели класса не загрузились')
  const models = await response.arrayBuffer()
  signal.throwIfAborted()
  return buildInWorker(models, signal)
}
