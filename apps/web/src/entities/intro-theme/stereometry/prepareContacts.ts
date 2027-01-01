import { bakeContactMap, type ContactBody } from './contactMap'

export type ContactRequest = { street: ContactBody[]; city: ContactBody[] }
export type ContactMaps = { street: Uint8Array; city: Uint8Array }

function calculate({ street, city }: ContactRequest): ContactMaps {
  return { street: bakeContactMap(street), city: bakeContactMap(city) }
}

async function buildInWorker(request: ContactRequest, signal: AbortSignal): Promise<ContactMaps> {
  const worker = new Worker(new URL('./contacts.worker.ts', import.meta.url), { type: 'module' })
  let cancel = () => {}
  try {
    return await new Promise<ContactMaps>((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      if (signal.aborted) return cancel()
      worker.onmessage = ({ data }: MessageEvent<ContactMaps>) => resolve(data)
      worker.onerror = (event) => {
        event.preventDefault()
        reject(new Error('Воркер контактных теней не запустился'))
      }
      worker.onmessageerror = () => reject(new Error('Воркер не передал карты теней'))
      worker.postMessage(request)
    })
  } finally {
    signal.removeEventListener('abort', cancel)
    worker.terminate()
  }
}

// Никакой дополнительной загрузки больших карт: те же байты возвращаются передачей двух буферов.
export async function prepareContactMaps(street: ContactBody[], city: ContactBody[], signal: AbortSignal): Promise<ContactMaps> {
  signal.throwIfAborted()
  const request = { street, city }
  if (typeof Worker !== 'undefined') {
    try {
      return await buildInWorker(request, signal)
    } catch (error) {
      if (signal.aborted) throw error
    }
  }
  // Если воркеры недоступны, остаётся прежний точный алгоритм.
  signal.throwIfAborted()
  return calculate(request)
}
