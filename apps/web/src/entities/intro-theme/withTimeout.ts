// На плохой сети чанк может грузиться бесконечно: дольше не ждём, игра идёт без анимации
export const LOAD_TIMEOUT_MS = 4000

export async function withTimeout<T>(loading: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Load timed out')), LOAD_TIMEOUT_MS)
  })
  try {
    return await Promise.race([loading, timeout])
  } finally {
    clearTimeout(timer)
  }
}
