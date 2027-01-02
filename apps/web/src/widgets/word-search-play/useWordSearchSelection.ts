import type { PlayWordSearchSegment } from '@nataskium/shared/schemas'
import { computed, ref, type Ref } from 'vue'
import { segmentCellKeys, wsCellKey } from './store'

export type GridPoint = { row: number; col: number }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function isOnAllowedAxis(a: GridPoint, b: GridPoint, allowDiagonals: boolean): boolean {
  const dr = Math.abs(b.row - a.row)
  const dc = Math.abs(b.col - a.col)
  if (dr === 0 && dc === 0) return false
  if (dr === 0 || dc === 0) return true
  return allowDiagonals && dr === dc
}

// Проецирует вектор (start -> target) на ближайшую разрешённую ось сетки
export function snapEndCell(
  start: GridPoint,
  target: GridPoint,
  width: number,
  height: number,
  allowDiagonals: boolean,
): GridPoint {
  const dr = target.row - start.row
  const dc = target.col - start.col
  if (dr === 0 && dc === 0) return start

  const absR = Math.abs(dr)
  const absC = Math.abs(dc)

  if (!allowDiagonals) {
    return absC >= absR
      ? { row: start.row, col: clamp(target.col, 0, width - 1) }
      : { row: clamp(target.row, 0, height - 1), col: start.col }
  }

  const angle = Math.atan2(dr, dc)
  const octant = Math.round(angle / (Math.PI / 4))
  const stepR = Math.sign(Math.round(Math.sin((octant * Math.PI) / 4) * 10))
  const stepC = Math.sign(Math.round(Math.cos((octant * Math.PI) / 4) * 10))

  const dist = stepR !== 0 && stepC !== 0 ? Math.max(absR, absC) : stepR === 0 ? absC : absR
  let maxSteps = dist
  if (stepR > 0) maxSteps = Math.min(maxSteps, height - 1 - start.row)
  else if (stepR < 0) maxSteps = Math.min(maxSteps, start.row)
  if (stepC > 0) maxSteps = Math.min(maxSteps, width - 1 - start.col)
  else if (stepC < 0) maxSteps = Math.min(maxSteps, start.col)

  return {
    row: start.row + stepR * maxSteps,
    col: start.col + stepC * maxSteps,
  }
}

export function useWordSearchSelection(options: {
  gridEl: Ref<HTMLElement | null>
  width: Ref<number>
  height: Ref<number>
  allowDiagonals: Ref<boolean>
  disabled: Ref<boolean>
  onSelect: (segment: PlayWordSearchSegment) => void
}) {
  const dragStart = ref<GridPoint | null>(null)
  const dragEnd = ref<GridPoint | null>(null)
  const anchorCell = ref<GridPoint | null>(null)
  let activePointerId: number | null = null

  const activeSelectionKeys = computed<Set<string>>(() => {
    if (dragStart.value !== null && dragEnd.value !== null) {
      return new Set(
        segmentCellKeys({
          startRow: dragStart.value.row,
          startCol: dragStart.value.col,
          endRow: dragEnd.value.row,
          endCol: dragEnd.value.col,
        }),
      )
    }
    if (anchorCell.value !== null) {
      return new Set([wsCellKey(anchorCell.value.row, anchorCell.value.col)])
    }
    return new Set()
  })

  function pointFromClient(clientX: number, clientY: number): GridPoint | null {
    const el = options.gridEl.value
    if (el === null || options.width.value === 0 || options.height.value === 0) return null
    const rect = el.getBoundingClientRect()
    const style = window.getComputedStyle(el)
    const padLeft = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.borderLeftWidth) || 0)
    const padRight = (Number.parseFloat(style.paddingRight) || 0) + (Number.parseFloat(style.borderRightWidth) || 0)
    const padTop = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.borderTopWidth) || 0)
    const padBottom = (Number.parseFloat(style.paddingBottom) || 0) + (Number.parseFloat(style.borderBottomWidth) || 0)
    const innerWidth = rect.width - padLeft - padRight
    const innerHeight = rect.height - padTop - padBottom
    if (innerWidth <= 0 || innerHeight <= 0) return null
    const col = clamp(Math.floor(((clientX - rect.left - padLeft) / innerWidth) * options.width.value), 0, options.width.value - 1)
    const row = clamp(Math.floor(((clientY - rect.top - padTop) / innerHeight) * options.height.value), 0, options.height.value - 1)
    return { row, col }
  }

  function handleTap(cell: GridPoint): void {
    if (anchorCell.value === null) {
      anchorCell.value = cell
      return
    }
    if (anchorCell.value.row === cell.row && anchorCell.value.col === cell.col) {
      anchorCell.value = null
      return
    }
    if (isOnAllowedAxis(anchorCell.value, cell, options.allowDiagonals.value)) {
      const start = anchorCell.value
      anchorCell.value = null
      options.onSelect({
        startRow: start.row,
        startCol: start.col,
        endRow: cell.row,
        endCol: cell.col,
      })
      return
    }
    anchorCell.value = cell
  }

  function onPointerDown(event: PointerEvent): void {
    if (options.disabled.value || activePointerId !== null) return
    if (event.button !== 0 && event.pointerType === 'mouse') return
    const point = pointFromClient(event.clientX, event.clientY)
    if (point === null) return
    activePointerId = event.pointerId
    options.gridEl.value?.setPointerCapture?.(event.pointerId)
    dragStart.value = point
    dragEnd.value = point
  }

  function onPointerMove(event: PointerEvent): void {
    if (activePointerId !== event.pointerId || dragStart.value === null) return
    const raw = pointFromClient(event.clientX, event.clientY)
    if (raw === null) return
    dragEnd.value = snapEndCell(
      dragStart.value,
      raw,
      options.width.value,
      options.height.value,
      options.allowDiagonals.value,
    )
  }

  function finishPointer(event: PointerEvent, commit: boolean): void {
    if (activePointerId !== event.pointerId) return
    activePointerId = null
    if (options.gridEl.value?.hasPointerCapture?.(event.pointerId)) {
      options.gridEl.value.releasePointerCapture(event.pointerId)
    }

    const start = dragStart.value
    const end = dragEnd.value
    dragStart.value = null
    dragEnd.value = null

    if (!commit || options.disabled.value || start === null || end === null) return

    if (start.row === end.row && start.col === end.col) {
      handleTap(start)
      return
    }

    anchorCell.value = null
    options.onSelect({
      startRow: start.row,
      startCol: start.col,
      endRow: end.row,
      endCol: end.col,
    })
  }

  function onPointerUp(event: PointerEvent): void {
    finishPointer(event, true)
  }

  function onPointerCancel(event: PointerEvent): void {
    finishPointer(event, false)
  }

  function onCellKeydown(row: number, col: number, event: KeyboardEvent): void {
    if (options.disabled.value) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleTap({ row, col })
    } else if (event.key === 'Escape') {
      anchorCell.value = null
    }
  }

  function onCellTap(cell: GridPoint): void {
    if (!options.disabled.value) handleTap(cell)
  }

  function clearSelection(): void {
    dragStart.value = null
    dragEnd.value = null
    anchorCell.value = null
    activePointerId = null
  }

  return {
    anchorCell,
    activeSelectionKeys,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onCellKeydown,
    onCellTap,
    pointFromClient,
    clearSelection,
  }
}
