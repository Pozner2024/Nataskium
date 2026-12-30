// Терраса с цветами: больше 200 тысяч вершин, поэтому расчёт идёт в воркере, пока открыт стартовый экран
import type { Mesh } from './mesh'

export { STRIDE } from './mesh'
export type { Cluster, GroupName, Mesh } from './mesh'

export function prepareBlossom(signal: AbortSignal): Promise<Mesh> {
  if (signal.aborted) return Promise.reject(signal.reason)
  const worker = new Worker(new URL('./blossom.worker.ts', import.meta.url), { type: 'module' })
  let cancel = () => {}
  return new Promise<Mesh>((resolve, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: MessageEvent<Mesh>) => resolve(data)
    worker.onerror = (event) => {
      event.preventDefault()
      reject(new Error('Воркер террасы не запустился'))
    }
    worker.postMessage(null)
  }).finally(() => {
    worker.terminate()
    signal.removeEventListener('abort', cancel)
  })
}
