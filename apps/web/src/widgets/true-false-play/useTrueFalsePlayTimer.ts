import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useTrueFalsePlayStore } from './store'

export function useTrueFalsePlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useTrueFalsePlayStore())
}
