import { usePlayStoreTimer, type PlayTimerView } from '@/features/play-session'
import { useShortAnswerPlayStore } from './store'

export function useShortAnswerPlayTimer(): PlayTimerView {
  return usePlayStoreTimer(useShortAnswerPlayStore())
}
