import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useMissingLettersPlayStore } from './store'

export function useMissingLettersPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useMissingLettersPlayStore())
}
