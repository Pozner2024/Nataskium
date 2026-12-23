import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useRankOrderPlayStore } from './store'

export function useRankOrderPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useRankOrderPlayStore())
}
