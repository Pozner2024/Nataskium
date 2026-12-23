import type { Ref } from 'vue'
import { rectOf, usePointerDrag, windowOrElementBottom, type ScrollZone } from '@/features/pointer-drag'
import { hitTarget } from './dragGeometry'
import type { DropTarget } from './types'

// from — индекс определения, у которого стояло слово; null — слово взято из лотка
export type DragSource = { term: number; from: number | null }

type DragOptions = {
  tray: Readonly<Ref<HTMLElement | null>>
  // Что листать при перетаскивании у края: слот проигрывателя; null — window
  scrollContainer?: Readonly<Ref<HTMLElement | null>> | null
  // Полоса автопрокрутки; по умолчанию — от низа лотка до низа контейнера (окна)
  scrollZone?: () => ScrollZone
  definitions: () => readonly (HTMLElement | null)[]
  isLocked: Readonly<Ref<boolean>>
  onLift: (source: DragSource) => void
  onDrop: (source: DragSource, target: DropTarget | null) => void
}

export function useMatchingDrag(options: DragOptions) {
  function measure() {
    return { tray: rectOf(options.tray.value), definitions: options.definitions().map(rectOf) }
  }

  return usePointerDrag<DragSource, DropTarget, ReturnType<typeof measure>>({
    isLocked: options.isLocked,
    measure,
    hitTest: (point, { tray, definitions }) => hitTarget(point, tray, definitions),
    autoScroll: {
      container: () => options.scrollContainer?.value ?? null,
      zone: (container, { tray }) =>
        options.scrollZone?.() ?? { top: tray?.bottom ?? 0, bottom: windowOrElementBottom(container) },
    },
    onLift: options.onLift,
    onDrop: options.onDrop,
  })
}
