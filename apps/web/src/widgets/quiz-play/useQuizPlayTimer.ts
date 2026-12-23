import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { usePlayStore } from './store'

export function useQuizPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(usePlayStore())
}
