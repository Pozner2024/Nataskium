import { ref } from 'vue'
import { playApi } from '@/entities/quiz'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'

const NOT_FOUND_STATUS = 404

export type PlayLoadStatus = 'loading' | 'ready' | 'notFound' | 'failed'
type PlayResponse = Awaited<ReturnType<typeof playApi.get>>

type PlayLoaderOptions<K extends PlayResponse['type']> = {
  type: K
  apply: (response: Extract<PlayResponse, { type: K }>) => void
  onReset?: () => void
}

// Загрузка для игр на одном поле (кроссворд, поиск слов, порядок, пары): проверки идут по ходу игры,
// и их ошибки показывает само поле, а не страница
export function usePlayLoader<K extends PlayResponse['type']>({ type, apply, onReset }: PlayLoaderOptions<K>) {
  const source = ref<PlaySource | null>(null)
  const status = ref<PlayLoadStatus>('loading')
  let epoch = 0

  // Ответы запросов, отправленных раньше, больше не нужны
  function invalidate(): void {
    epoch += 1
  }

  // Возвращает проверку: прохождение всё ещё то же, что при отправке запроса
  function track(): () => boolean {
    const startedEpoch = epoch
    return () => startedEpoch === epoch
  }

  function accept(response: PlayResponse): void {
    if (response.type !== type) {
      status.value = 'notFound'
      return
    }
    apply(response as Extract<PlayResponse, { type: K }>)
    status.value = 'ready'
  }

  async function load(nextSource?: PlaySource | null, initial?: PlayResponse): Promise<void> {
    if (nextSource !== undefined) source.value = nextSource
    invalidate()
    onReset?.()
    if (initial !== undefined) {
      accept(initial)
      return
    }
    const loadFrom = source.value
    if (!isPlaySourceValid(loadFrom)) {
      status.value = 'notFound'
      return
    }
    status.value = 'loading'
    const isCurrent = track()
    try {
      const response = await playApi.get(loadFrom)
      if (isCurrent()) accept(response)
    } catch (error) {
      if (!isCurrent()) return
      status.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'failed'
    }
  }

  function dispose(): void {
    invalidate()
    source.value = null
    status.value = 'loading'
  }

  return { source, status, load, invalidate, track, dispose }
}
