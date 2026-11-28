import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { usePlayTimer, type PlayTimerView } from '@/features/play-session'
import { useFillBlanksPlayStore } from './store'

export function useFillBlanksPlayTimer(): PlayTimerView {
  const store = useFillBlanksPlayStore()
  const { timer, startedAt, elapsedSeconds, timedOut, phase } = storeToRefs(store)
  return usePlayTimer({
    timer,
    startedAt,
    elapsedSeconds,
    timedOut,
    isFinished: computed(() => phase.value === 'result'),
    // Позднее связывание: метод store может быть подменён после создания таймера
    expire: () => store.expire(),
  })
}
