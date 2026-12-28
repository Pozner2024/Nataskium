import type { SynthesizedSound } from './serveSounds'

// urls: имя звука в воркере — адрес MP3, который он заменяет
export type SynthesisSource = { createWorker: () => Worker; urls: Record<string, string> }
export type Synthesis = {
  // null — посчитать не удалось, undefined — этот звук не синтезируется
  get: (url: string) => Promise<ArrayBuffer | null> | undefined
  isPending: (url: string) => boolean
  dispose: () => void
}

export function createSynthesis({ createWorker, urls }: SynthesisSource): Synthesis | null {
  if (typeof Worker === 'undefined') return null
  let worker: Worker
  try {
    worker = createWorker()
  } catch {
    return null
  }
  const pending = new Map<string, (wav: ArrayBuffer | null) => void>()
  const results = new Map(Object.values(urls).map(url => [url, new Promise<ArrayBuffer | null>(resolve => pending.set(url, resolve))]))

  function settle(url: string, wav: ArrayBuffer | null): void {
    pending.get(url)?.(wav)
    pending.delete(url)
    if (!pending.size) worker.terminate()
  }

  function dispose(): void {
    for (const url of [...pending.keys()]) settle(url, null)
  }

  worker.onmessage = ({ data }: MessageEvent<SynthesizedSound>) => {
    const url = urls[data.name]
    if (url) settle(url, data.wav)
  }
  worker.onerror = (event) => {
    event.preventDefault()
    dispose()
  }

  return { get: url => results.get(url), isPending: url => pending.has(url), dispose }
}
