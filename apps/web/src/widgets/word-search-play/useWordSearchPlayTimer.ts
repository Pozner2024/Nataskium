import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { usePlayTimer, type PlayTimerView } from '@/features/play-session'
import { useWordSearchPlayStore } from './store'

export function useWordSearchPlayTimer(): PlayTimerView {
  const store = useWordSearchPlayStore()
  const { timer, startedAt, elapsedSeconds, timedOut, phase } = storeToRefs(store)
  return usePlayTimer({
    timer,
    startedAt,
    elapsedSeconds,
    timedOut,
    isFinished: computed(() => phase.value === 'result'),
    expire: () => store.expire(),
  })
}
