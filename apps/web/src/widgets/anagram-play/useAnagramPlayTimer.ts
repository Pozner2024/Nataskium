import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { usePlayTimer, type PlayTimerView } from '@/features/play-session'
import { useAnagramPlayStore } from './store'

export function useAnagramPlayTimer(): PlayTimerView {
  const store = useAnagramPlayStore()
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
