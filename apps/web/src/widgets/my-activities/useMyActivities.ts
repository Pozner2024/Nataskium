import { onMounted, ref } from 'vue'
import type { Activity, ActivityType } from '@/entities/activity'
import { anagramApi } from '@/entities/anagram'
import { comboApi } from '@/entities/combo'
import { crosswordApi } from '@/entities/crossword'
import { fillBlanksApi } from '@/entities/fill-blanks'
import { flipPairsApi } from '@/entities/flip-pairs'
import { groupSortApi } from '@/entities/group-sort'
import { matchingApi } from '@/entities/matching'
import { quizApi } from '@/entities/quiz'
import { rankOrderApi } from '@/entities/rank-order'
import { shortAnswerApi } from '@/entities/short-answer'
import { trueFalseApi } from '@/entities/true-false'
import { wordSearchApi } from '@/entities/word-search'
import { authorizedRequest } from '@/features/auth'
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
  combo: comboApi,
}

// Список общий для всех типов (GET /api/quizzes), удаление — через API своего типа
export function useMyActivities() {
  const activities = ref<Activity[]>([])
  const status = ref<ActivitiesStatus>('loading')
  const isRemoveFailed = ref(false)
  const isRemoving = ref(false)

  async function load(): Promise<void> {
    isRemoveFailed.value = false
    status.value = 'loading'
    try {
      const { quizzes } = await authorizedRequest((accessToken) => quizApi.list(accessToken))
      activities.value = quizzes
      status.value = 'ready'
    } catch {
      status.value = 'error'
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
      activities.value = activities.value.filter((item) => item.id !== activity.id)
    } catch {
      isRemoveFailed.value = true
    } finally {
      isRemoving.value = false
    }
  }

  // Токен есть только в браузере: на сервере страница остаётся в состоянии загрузки
  onMounted(load)

  return { activities, status, isRemoveFailed, load, remove }
}
