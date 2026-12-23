import type { QuizTimer } from '@nataskium/shared/schemas'
import { computed, toRef } from 'vue'
import { usePlayTimer, type PlayTimerView } from './usePlayTimer'

type PlayTimerStore = {
  timer: QuizTimer
  startedAt: number | null
  elapsedSeconds: number | null
  timedOut: boolean
  phase: string
  expire: () => Promise<void> | void
}

export function usePlayStoreTimer(store: PlayTimerStore): PlayTimerView {
  return usePlayTimer({
    timer: toRef(store, 'timer'),
    startedAt: toRef(store, 'startedAt'),
    elapsedSeconds: toRef(store, 'elapsedSeconds'),
    timedOut: toRef(store, 'timedOut'),
    isFinished: computed(() => store.phase === 'result'),
    // Позднее связывание: метод store может быть подменён после создания таймера
    expire: () => store.expire(),
  })
}
