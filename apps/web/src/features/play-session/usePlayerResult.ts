import { hasInjectionContext, inject, onScopeDispose, watch } from 'vue'
import { PLAYER_RESULT_KEY } from './playerKeys'

export function usePlayerResult(isFinished: () => boolean): void {
  if (!hasInjectionContext()) return
  const finished = inject(PLAYER_RESULT_KEY, null)
  if (!finished) return

  watch(isFinished, (value) => {
    finished.value = value
  }, { immediate: true })
  onScopeDispose(() => {
    finished.value = false
  })
}
