import type { AiSlotLimits } from '../types'

// Трекер одновременных ИИ-генераций в памяти процесса (реплика api одна)
export type AiSlots = {
  tryAcquire(teacherId: string): (() => void) | null
}

function increment(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

function decrement(counts: Map<string, number>, key: string): void {
  const left = (counts.get(key) ?? 1) - 1
  if (left <= 0) counts.delete(key)
  else counts.set(key, left)
}

export function makeAiSlots({ total, perTeacher }: AiSlotLimits): AiSlots {
  let active = 0
  const byTeacher = new Map<string, number>()

  return {
    tryAcquire(teacherId: string) {
      if (active >= total) return null
      if ((byTeacher.get(teacherId) ?? 0) >= perTeacher) return null
      active++
      increment(byTeacher, teacherId)
      let released = false
      return () => {
        if (released) return
        released = true
        active--
        decrement(byTeacher, teacherId)
      }
    },
  }
}
