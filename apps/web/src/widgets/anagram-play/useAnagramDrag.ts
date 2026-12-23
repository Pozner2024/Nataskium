import type { Ref } from 'vue'
import { contains, rectOf, usePointerDrag, type DragPoint } from '@/features/pointer-drag'

export type LetterDragSource = { letterIndex: number; fromSlot: number | null }
export type LetterDropTarget = { kind: 'slot'; index: number } | { kind: 'bank' }

type DragOptions = {
  bank: Readonly<Ref<HTMLElement | null>>
  slots: () => readonly (HTMLElement | null)[]
  isLocked: Readonly<Ref<boolean>>
  onDrop: (source: LetterDragSource, target: LetterDropTarget | null) => void
}

export function useAnagramDrag(options: DragOptions) {
  function measure() {
    return { bank: rectOf(options.bank.value), slots: options.slots().map(rectOf) }
  }

  function hitTest(point: DragPoint, { bank, slots }: ReturnType<typeof measure>): LetterDropTarget | null {
    const index = slots.findIndex((rect) => rect !== null && contains(rect, point))
    if (index !== -1) return { kind: 'slot', index }
    return bank && contains(bank, point) ? { kind: 'bank' } : null
  }

  return usePointerDrag<LetterDragSource, LetterDropTarget, ReturnType<typeof measure>>({
    isLocked: options.isLocked,
    measure,
    hitTest,
    onDrop: options.onDrop,
  })
}
