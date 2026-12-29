// Предметы на столе: 59 тысяч вершин, поэтому расчёт идёт в воркере, пока открыт стартовый экран
import type { Mesh } from './mesh'

export { STRIDE } from './mesh'
export type { Group, Mesh } from './mesh'

export function prepareDesk(signal: AbortSignal): Promise<Mesh> {
  if (signal.aborted) return Promise.reject(signal.reason)
  const worker = new Worker(new URL('./desk.worker.ts', import.meta.url), { type: 'module' })
  let cancel = () => {}
  return new Promise<Mesh>((resolve, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: MessageEvent<Mesh>) => resolve(data)
    worker.onerror = (event) => {
      event.preventDefault()
      reject(new Error('Воркер стола не запустился'))
    }
    worker.postMessage(null)
  }).finally(() => {
    worker.terminate()
    signal.removeEventListener('abort', cancel)
  })
}
