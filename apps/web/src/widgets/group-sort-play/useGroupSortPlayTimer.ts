import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useGroupSortPlayStore } from './store'

export function useGroupSortPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useGroupSortPlayStore())
}
