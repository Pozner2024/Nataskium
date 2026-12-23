import type { Ref } from 'vue'
import { contains, rectOf, usePointerDrag, visibleRectOf, windowOrElementBottom, type DragPoint } from '@/features/pointer-drag'

export type DragSource = { item: number; fromGroup: number | null }
export type DropTarget = { kind: 'tray' } | { kind: 'group'; index: number }

type DragOptions = {
  tray: Readonly<Ref<HTMLElement | null>>
  // Что листать при перетаскивании у края: слот проигрывателя; null — window
  scrollContainer?: Readonly<Ref<HTMLElement | null>> | null
  groups: () => readonly (HTMLElement | null)[]
  isLocked: Readonly<Ref<boolean>>
  onLift: (source: DragSource) => void
  onDrop: (source: DragSource, target: DropTarget | null) => void
}

export function useGroupSortDrag(options: DragOptions) {
  function measure() {
    return { tray: visibleRectOf(options.tray.value), groups: options.groups().map(rectOf) }
  }

  function hitTest(point: DragPoint, { tray, groups }: ReturnType<typeof measure>): DropTarget | null {
    const index = groups.findIndex((rect) => rect !== null && contains(rect, point))
    if (index !== -1) return { kind: 'group', index }
    return tray && contains(tray, point) ? { kind: 'tray' } : null
  }

  return usePointerDrag<DragSource, DropTarget, ReturnType<typeof measure>>({
    isLocked: options.isLocked,
    measure,
    hitTest,
    autoScroll: {
      container: () => options.scrollContainer?.value ?? null,
      // Палец выше контейнера тоже листает вверх, поэтому зона начинается не ниже пальца
      zone: (container, _targets, point) => ({
        top: Math.min(container ? container.getBoundingClientRect().top : 0, point.y),
        bottom: windowOrElementBottom(container),
      }),
    },
    onLift: options.onLift,
    onDrop: options.onDrop,
  })
}
