import { type ActivityKind, LIBRARY_SEARCH_MIN_LENGTH } from '@nataskium/shared/schemas'
import { computed, ref, shallowRef } from 'vue'
import { type LibraryListItem, type LibraryListParams, libraryApi } from '@/entities/library'

export type BrowserStatus = 'loading' | 'ready' | 'error'
type ListFilters = Omit<LibraryListParams, 'page' | 'cursor'>
type NextListParams = Extract<LibraryListParams, { cursor: string }>

// Список раздела библиотеки или всех заданий одного типа: поиск сбрасывает список, «Показать ещё» дописывает следующую страницу
export function useLibraryBrowser(group: () => string | null, type: () => ActivityKind | undefined) {
  const search = ref('')
  const appliedSearch = ref<string | null>(null)
  const quizzes = ref<LibraryListItem[]>([])
  const seen = new Set<number>()
  const continuation = shallowRef<NextListParams | null>(null)
  const hasNext = computed(() => continuation.value !== null)
  const status = ref<BrowserStatus>('loading')
  const isLoadingMore = ref(false)
  const isMoreFailed = ref(false)
  const isSearchTooShort = ref(false)
  // Ответ на устаревший запрос (поиск успели сменить) не должен затереть свежий
  let requestId = 0

  function listFilters(): ListFilters {
    const kind = type()
    return { group: group(), q: appliedSearch.value, ...(kind === undefined ? {} : { type: kind }) }
  }

  function setContinuation(filters: ListFilters, cursor: string | null | undefined): void {
    continuation.value = cursor ? { ...filters, cursor } : null
  }

  function appendQuizzes(items: LibraryListItem[]): void {
    for (const quiz of items) {
      if (seen.has(quiz.number)) continue
      seen.add(quiz.number)
      quizzes.value.push(quiz)
    }
  }

  async function reload(): Promise<void> {
    const id = ++requestId
    status.value = 'loading'
    isLoadingMore.value = false
    isMoreFailed.value = false
    continuation.value = null
    const filters = listFilters()
    try {
      const response = await libraryApi.list({ ...filters, page: 1 })
      if (id !== requestId) return
      quizzes.value = []
      seen.clear()
      appendQuizzes(response.quizzes)
      setContinuation(filters, response.nextCursor)
      status.value = 'ready'
    } catch {
      if (id === requestId) status.value = 'error'
    }
  }

  async function loadMore(): Promise<void> {
    const params = continuation.value
    if (isLoadingMore.value || params === null) return
    const id = requestId
    isLoadingMore.value = true
    isMoreFailed.value = false
    try {
      const response = await libraryApi.list(params)
      if (id !== requestId) return
      appendQuizzes(response.quizzes)
      setContinuation(params, response.nextCursor)
    } catch {
      if (id === requestId) isMoreFailed.value = true
    } finally {
      if (id === requestId) isLoadingMore.value = false
    }
  }

  async function applySearch(): Promise<void> {
    const query = search.value.trim()
    isSearchTooShort.value = query.length > 0 && query.length < LIBRARY_SEARCH_MIN_LENGTH
    if (isSearchTooShort.value) return
    const next = query === '' ? null : query
    if (next === appliedSearch.value && status.value === 'ready') return
    appliedSearch.value = next
    await reload()
  }

  return {
    search,
    appliedSearch,
    quizzes,
    hasNext,
    status,
    isLoadingMore,
    isMoreFailed,
    isSearchTooShort,
    reload,
    loadMore,
    applySearch,
  }
}
