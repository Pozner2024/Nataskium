export type ConcurrencySlots = {
  // null — свободных слотов нет; иначе функция освобождения, повторный вызов безопасен
  tryAcquire(key: string): (() => void) | null
}

// Счётчик одновременных операций в памяти процесса (реплика api одна)
export function makeConcurrencySlots({ total, perKey }: { total: number; perKey: number }): ConcurrencySlots {
  let active = 0
  const byKey = new Map<string, number>()

  function release(key: string): void {
    active--
    const left = (byKey.get(key) ?? 1) - 1
    if (left <= 0) byKey.delete(key)
    else byKey.set(key, left)
  }

  return {
    tryAcquire(key) {
      const taken = byKey.get(key) ?? 0
      if (active >= total || taken >= perKey) return null
      active++
      byKey.set(key, taken + 1)
      let released = false
      return () => {
        if (released) return
        released = true
        release(key)
      }
    },
  }
}
