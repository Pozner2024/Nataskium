import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useCrosswordPlayStore } from './store'

export function useCrosswordPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useCrosswordPlayStore())
}
