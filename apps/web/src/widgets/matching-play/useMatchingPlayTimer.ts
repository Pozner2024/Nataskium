import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useMatchingPlayStore } from './store'

export function useMatchingPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useMatchingPlayStore())
}
