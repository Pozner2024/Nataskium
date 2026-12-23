import type { Ref } from 'vue'
import { contains, rectOf, usePointerDrag, visibleRectOf, windowOrElementBottom, type ScrollZone } from '@/features/pointer-drag'
import { hitTarget } from './dragGeometry'
import type { DropTarget } from './types'

// from — индекс пропуска, в котором стояло слово; null — слово взято из банка
export type DragSource = { word: number; from: number | null }

type DragOptions = {
  tray: Readonly<Ref<HTMLElement | null>>
  footer?: Readonly<Ref<HTMLElement | null>> | null
  // Что листать при перетаскивании у края: слот проигрывателя; null — window
  scrollContainer?: Readonly<Ref<HTMLElement | null>> | null
  // Полоса автопрокрутки; по умолчанию — от низа лотка до низа контейнера (окна)
  scrollZone?: () => ScrollZone
  blanks: () => readonly (HTMLElement | null)[]
  isLocked: Readonly<Ref<boolean>>
  onLift: (source: DragSource) => void
  onDrop: (source: DragSource, target: DropTarget | null) => void
}

export function useFillBlanksDrag(options: DragOptions) {
  function measure() {
    return {
      tray: visibleRectOf(options.tray.value),
      footer: visibleRectOf(options.footer?.value ?? null),
      blanks: options.blanks().map(rectOf),
    }
  }

  return usePointerDrag<DragSource, DropTarget, ReturnType<typeof measure>>({
    isLocked: options.isLocked,
    measure,
    hitTest: (point, { tray, blanks, footer }) => hitTarget(point, tray, blanks, footer),
    autoScroll: {
      container: () => options.scrollContainer?.value ?? null,
      // Над банком слов (в том числе в левой колонке на широком экране) текст не листается
      zone: (container, { tray }, point) => {
        if (tray && contains(tray, point)) return null
        return options.scrollZone?.() ?? { top: tray?.bottom ?? 0, bottom: windowOrElementBottom(container) }
      },
    },
    onLift: options.onLift,
    onDrop: options.onDrop,
  })
}
