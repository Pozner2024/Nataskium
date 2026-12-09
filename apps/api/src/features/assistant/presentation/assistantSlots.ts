import type { AssistantSlotLimits } from '../types'

// Трекер одновременных запросов к ассистенту в памяти процесса (реплика api одна)
export type AssistantSlots = {
  tryAcquire(callerKey: string): (() => void) | null
}

function increment(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

function decrement(counts: Map<string, number>, key: string): void {
  const left = (counts.get(key) ?? 1) - 1
  if (left <= 0) counts.delete(key)
  else counts.set(key, left)
}

export function makeAssistantSlots({ total, perCaller }: AssistantSlotLimits): AssistantSlots {
  let active = 0
  const byCaller = new Map<string, number>()

  return {
    tryAcquire(callerKey: string) {
      if (active >= total) return null
      if ((byCaller.get(callerKey) ?? 0) >= perCaller) return null
      active++
      increment(byCaller, callerKey)
      let released = false
      return () => {
        if (released) return
        released = true
        active--
        decrement(byCaller, callerKey)
      }
    },
  }
}
