import { contains, type DragPoint, type DragRect } from '@/features/pointer-drag'
import type { DropTarget } from './types'

export { autoScrollStep, exceedsThreshold } from '@/features/pointer-drag'
export type { DragRect as Rect } from '@/features/pointer-drag'

// Целью считается вся карточка определения. Лоток проверяется первым: карточки, уехавшие под липкий лоток,
// под пальцем не видны и целью быть не должны
export function hitTarget(point: DragPoint, tray: DragRect | null, definitions: readonly (DragRect | null)[]): DropTarget | null {
  if (tray && contains(tray, point)) return { kind: 'tray' }
  const index = definitions.findIndex((rect) => rect !== null && contains(rect, point))
  return index === -1 ? null : { kind: 'definition', index }
}
