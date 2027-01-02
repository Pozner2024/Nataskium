import { onBeforeUnmount, onMounted } from 'vue'
import { useAuthStore } from './store'

// Редактор с несохранённым черновиком не закрывается, если сессия закончилась сама: её можно продолжить,
// войдя снова в соседней вкладке. Другой учитель или явный выход черновик стирают
export function useSessionDraft(isUnsaved: () => boolean): void {
  const auth = useAuthStore()
  onMounted(() => auth.addDraft(isUnsaved))
  onBeforeUnmount(() => auth.removeDraft(isUnsaved))
}
