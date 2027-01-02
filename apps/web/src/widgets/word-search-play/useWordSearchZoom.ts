import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import type { GridPoint } from './useWordSearchSelection'

export const MIN_COMFORTABLE_CELL_PX = 28

export function fittedCellSize(frameWidth: number, inset: number, gap: number, columns: number): number {
  if (columns <= 0) return 0
  return Math.max(0, (frameWidth - inset - gap * (columns - 1)) / columns)
}

function sumPx(...values: string[]): number {
  return values.reduce((sum, value) => sum + (Number.parseFloat(value) || 0), 0)
}

// Крупные клетки на узком экране: сетка листается вбок внутри рамки
export function useWordSearchZoom(options: {
  frameEl: Ref<HTMLElement | null>
  gridEl: Ref<HTMLElement | null>
  columns: Ref<number>
  cellToKeep: (isZoomed: boolean) => GridPoint | null
}) {
  const canZoom = ref(false)
  const isZoomed = ref(false)
  let observer: ResizeObserver | null = null

  // Размер считается от ширины рамки: сами клетки в крупном виде уже увеличены
  function measure(): void {
    const frame = options.frameEl.value
    const grid = options.gridEl.value
    if (!frame || !grid) return
    const style = window.getComputedStyle(grid)
    const inset = sumPx(style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth)
    const size = fittedCellSize(frame.clientWidth, inset, sumPx(style.columnGap), options.columns.value)
    canZoom.value = size > 0 && size < MIN_COMFORTABLE_CELL_PX
    if (!canZoom.value) isZoomed.value = false
  }

  async function toggleZoom(): Promise<void> {
    const cell = options.cellToKeep(isZoomed.value)
    isZoomed.value = !isZoomed.value
    await nextTick()
    if (!cell) return
    const button = options.gridEl.value?.querySelectorAll('button')[cell.row * options.columns.value + cell.col]
    button?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }

  watch(options.columns, measure, { flush: 'post' })

  onMounted(() => {
    measure()
    if (typeof ResizeObserver === 'undefined' || !options.frameEl.value) return
    observer = new ResizeObserver(measure)
    observer.observe(options.frameEl.value)
  })

  onBeforeUnmount(() => observer?.disconnect())

  return { canZoom, isZoomed, toggleZoom }
}
