import { contains, hasArea, type DragPoint, type DragRect } from '@/features/pointer-drag'
import type { DropTarget } from './types'

export { autoScrollStep, exceedsThreshold } from '@/features/pointer-drag'
export type { DragRect as Rect } from '@/features/pointer-drag'

// Лоток проверяется первым: пропуски, уехавшие под липкий лоток, под пальцем не видны и целью быть не должны.
// Нижняя полоса footer проверяется следующей: на широком экране текст под ней тоже не должен ловить сброс
export function hitTarget(
  point: DragPoint,
  tray: DragRect | null,
  blanks: readonly (DragRect | null)[],
  footer: DragRect | null = null,
): DropTarget | null {
  if (hasArea(tray) && contains(tray, point)) return { kind: 'tray' }
  if (hasArea(footer) && contains(footer, point)) return null
  const index = blanks.findIndex((rect) => hasArea(rect) && contains(rect, point))
  return index === -1 ? null : { kind: 'blank', index }
}
