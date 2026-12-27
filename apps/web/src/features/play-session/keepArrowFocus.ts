import { nextTick } from 'vue'
import { focusInPlace } from '@/shared'

// У края списка нажатая стрелка отключается и теряет фокус: он переходит на вторую стрелку той же карточки
export async function keepArrowFocus(event: Event): Promise<void> {
  const clicked = event.currentTarget
  if (!(clicked instanceof HTMLButtonElement)) return
  await nextTick()
  const available = clicked.parentElement?.querySelector<HTMLButtonElement>('button:not(:disabled)')
  focusInPlace(clicked.disabled ? available : clicked)
}
