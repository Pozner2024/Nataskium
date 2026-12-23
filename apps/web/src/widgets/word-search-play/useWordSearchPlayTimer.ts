import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useWordSearchPlayStore } from './store'

export function useWordSearchPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useWordSearchPlayStore())
}
