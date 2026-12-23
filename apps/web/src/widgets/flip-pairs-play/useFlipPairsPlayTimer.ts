import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useFlipPairsPlayStore } from './store'

export function useFlipPairsPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useFlipPairsPlayStore())
}
