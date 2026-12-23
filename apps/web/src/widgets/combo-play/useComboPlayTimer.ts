import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useComboPlayStore } from './store'

export function useComboPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useComboPlayStore())
}
