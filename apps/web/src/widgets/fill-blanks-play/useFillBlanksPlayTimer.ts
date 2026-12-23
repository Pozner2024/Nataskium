import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useFillBlanksPlayStore } from './store'

export function useFillBlanksPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useFillBlanksPlayStore())
}
