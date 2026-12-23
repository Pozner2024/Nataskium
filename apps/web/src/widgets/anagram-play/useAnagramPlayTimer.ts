import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useAnagramPlayStore } from './store'

export function useAnagramPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useAnagramPlayStore())
}
