import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import type { Activity, ActivityType } from '@/entities/activity'
import { anagramApi } from '@/entities/anagram'
import { comboApi } from '@/entities/combo'
import { crosswordApi } from '@/entities/crossword'
import { fillBlanksApi } from '@/entities/fill-blanks'
import { flipPairsApi } from '@/entities/flip-pairs'
import { folderApi, useFoldersStore } from '@/entities/folder'
import { groupSortApi } from '@/entities/group-sort'
import { matchingApi } from '@/entities/matching'
import { missingLettersApi } from '@/entities/missing-letters'
import { puzzleApi } from '@/entities/puzzle'
import { quizApi } from '@/entities/quiz'
import { rankOrderApi } from '@/entities/rank-order'
import { shortAnswerApi } from '@/entities/short-answer'
import { trueFalseApi } from '@/entities/true-false'
import { wordSearchApi } from '@/entities/word-search'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { useMyActivitiesStore } from './store'
import type { ActivitiesStatus } from './types'

const REMOVE_APIS: Record<ActivityType, { remove: (id: string, accessToken: string) => Promise<void> }> = {
  quiz: quizApi,
  matching: matchingApi,
  truefalse: trueFalseApi,
  fillblanks: fillBlanksApi,
  groupsort: groupSortApi,
  anagram: anagramApi,
  flippairs: flipPairsApi,
  crossword: crosswordApi,
  wordsearch: wordSearchApi,
  rankorder: rankOrderApi,
  shortanswer: shortAnswerApi,
  missingletters: missingLettersApi,
  puzzle: puzzleApi,
  combo: comboApi,
}

// Список общий для всех типов (GET /api/quizzes), удаление — через API своего типа.
// Кэш привязан к teacher.id и loginVersion: при возврате на вкладку список показывается сразу и обновляется в фоне,
// а при выходе или смене аккаунта сбрасывается.
export function useMyActivities() {
  const auth = useAuthStore()
  const store = useMyActivitiesStore()
  const foldersStore = useFoldersStore()

  const hasValidCache = () => store.isValidFor(auth.teacher?.id ?? null, auth.loginVersion)

  const activities = computed<Activity[]>(() => (hasValidCache() ? store.activities : []))
  const status = ref<ActivitiesStatus>(hasValidCache() ? 'ready' : 'loading')
  const isRemoveFailed = ref(false)
  const isRemoving = ref(false)
  let isDisposed = false

  async function load(): Promise<void> {
    if (status.value === 'retryingFolders') return
    isRemoveFailed.value = false
    const requestOwnerId = auth.teacher?.id ?? null
    const loginVersion = auth.loginVersion
    const hadCache = hasValidCache()
    const retryFolders = hadCache && status.value === 'foldersError'
    if (!hadCache) {
      store.clear()
      status.value = 'loading'
    } else if (retryFolders) {
      status.value = 'retryingFolders'
    }
    if (!retryFolders && !foldersStore.isValidFor(requestOwnerId, loginVersion)) {
      foldersStore.clear()
    }
    const loadGeneration = store.startLoad()

    try {
      const [{ quizzes }, foldersResult] = await Promise.all([
        retryFolders ? { quizzes: store.activities } : authorizedRequest((accessToken) => quizApi.list(accessToken)),
        authorizedRequest((accessToken) => folderApi.list(accessToken)).catch(() => null),
      ])
      if (!auth.isAuthenticated || auth.teacher?.id !== requestOwnerId || auth.loginVersion !== loginVersion) return
      if (!store.setActivities(quizzes, requestOwnerId, loginVersion, loadGeneration)) {
        // Со страницы ушли: новый запрос отменил бы загрузку страницы, открытой после неё
        if (isDisposed) return
        // Список изменили во время загрузки: ответ мог устареть, запрос повторяется
        if (retryFolders) status.value = 'foldersError'
        await load()
        return
      }
      if (requestOwnerId !== null && foldersResult !== null) {
        foldersStore.setFolders(foldersResult.folders, requestOwnerId, loginVersion)
      }
      status.value = foldersResult === null ? 'foldersError' : 'ready'
    } catch {
      if (!hadCache) status.value = 'error'
      else if (!foldersStore.isValidFor(requestOwnerId, loginVersion)) status.value = 'foldersError'
    } finally {
      if (status.value === 'retryingFolders') status.value = 'foldersError'
    }
  }

  async function remove(activity: Activity): Promise<void> {
    // Параллельное удаление игнорируется: повторное подтверждение не должно слать второй запрос
    if (isRemoving.value) return
    isRemoving.value = true
    isRemoveFailed.value = false
    try {
      const api = REMOVE_APIS[activity.type]
      await authorizedRequest((accessToken) => api.remove(activity.id, accessToken))
      store.removeById(activity.id)
      foldersStore.adjustQuizCount(activity.folderId ?? null, -1)
    } catch {
      isRemoveFailed.value = true
    } finally {
      isRemoving.value = false
    }
  }

  async function moveToFolder(activity: Activity, folderId: string | null): Promise<boolean> {
    const previousFolderId = activity.folderId ?? null
    if (previousFolderId === folderId) return true
    try {
      await authorizedRequest((accessToken) => quizApi.moveToFolder(activity.id, folderId, accessToken))
      store.setFolder(activity.id, folderId)
      foldersStore.adjustQuizCount(previousFolderId, -1)
      foldersStore.adjustQuizCount(folderId, 1)
      return true
    } catch {
      return false
    }
  }

  async function deleteFolder(folderId: string): Promise<boolean> {
    try {
      await authorizedRequest((accessToken) => folderApi.remove(folderId, accessToken))
      foldersStore.removeFolder(folderId)
      store.clearFolder(folderId)
      return true
    } catch {
      return false
    }
  }

  watch(
    () => foldersStore.lastMoved,
    (moved) => {
      if (!moved) return
      store.setFolder(moved.activityId, moved.folderId)
    },
    { flush: 'sync' },
  )

  // Токен есть только в браузере: на сервере страница остаётся в состоянии загрузки
  onMounted(load)
  onScopeDispose(() => { isDisposed = true })

  return { activities, status, isRemoveFailed, load, remove, moveToFolder, deleteFolder }
}
