import type { Watch } from './watch'

export async function prepareWatch(light: boolean, signal: AbortSignal) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./watch.worker.ts', import.meta.url), { type: 'module' })
  let cancel: () => void = () => {}
  try {
    return await new Promise<Watch>((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      worker.onmessage = ({ data }: MessageEvent<Watch>) => resolve(data)
      worker.onerror = (event) => {
        event.preventDefault()
        reject(new Error('Не удалось собрать механизм часов'))
      }
      worker.postMessage(light)
    })
  } finally {
    worker.terminate()
    signal.removeEventListener('abort', cancel)
  }
}
