import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { snapEndCell, useWordSearchSelection } from './useWordSearchSelection'

const SIZE = 10
const CELL = 30
const start = { row: 4, col: 4 }

describe('конец выделения прилипает к разрешённому направлению', () => {
  it.each([
    ['вправо с небольшим уклоном', { row: 5, col: 9 }, false, { row: 4, col: 9 }],
    ['вниз с небольшим уклоном', { row: 9, col: 5 }, false, { row: 9, col: 4 }],
    ['по диагонали, когда она запрещена', { row: 7, col: 7 }, false, { row: 4, col: 7 }],
    ['по диагонали', { row: 7, col: 7 }, true, { row: 7, col: 7 }],
    ['почти по диагонали', { row: 7, col: 8 }, true, { row: 8, col: 8 }],
    ['по диагонали назад и вверх', { row: 1, col: 1 }, true, { row: 1, col: 1 }],
    ['та же клетка', start, true, start],
  ])('%s', (_name, target, allowDiagonals, expected) => {
    expect(snapEndCell(start, target, SIZE, SIZE, allowDiagonals)).toEqual(expected)
  })

  it('из любой клетки в любую остаётся внутри сетки и на одной линии', () => {
    const cells = Array.from({ length: 35 }, (_, i) => ({ row: Math.floor(i / 7), col: i % 7 }))
    for (const from of cells) {
      for (const to of cells) {
        const end = snapEndCell(from, to, 7, 5, true)
        const rows = Math.abs(end.row - from.row)
        const cols = Math.abs(end.col - from.col)
        expect(end.row >= 0 && end.row < 5 && end.col >= 0 && end.col < 7).toBe(true)
        expect(rows === 0 || cols === 0 || rows === cols).toBe(true)
      }
    }
  })
})

describe('выделение слова', () => {
  const onSelect = vi.fn()
  const disabled = ref(false)

  function setup() {
    const gridEl = document.createElement('div')
    vi.spyOn(gridEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, SIZE * CELL, SIZE * CELL))
    return useWordSearchSelection({ gridEl: ref(gridEl), width: ref(SIZE), height: ref(SIZE), allowDiagonals: ref(false), disabled, onSelect })
  }
  const at = (row: number, col: number, pointerId = 1) =>
    new PointerEvent('pointer', { clientX: (col + 0.5) * CELL, clientY: (row + 0.5) * CELL, pointerId, pointerType: 'touch' })

  beforeEach(() => {
    onSelect.mockReset()
    disabled.value = false
  })

  it('пальцем: выделенные клетки видны во время движения, слово отправляется после отпускания', () => {
    const selection = setup()
    selection.onPointerDown(at(2, 1))
    selection.onPointerMove(at(3, 4))
    expect(selection.activeSelectionKeys.value.size).toBe(4)
    expect(onSelect).not.toHaveBeenCalled()
    selection.onPointerUp(at(3, 4))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ startRow: 2, startCol: 1, endRow: 2, endCol: 4 })
    expect(selection.activeSelectionKeys.value.size).toBe(0)
  })

  it('двумя нажатиями: первая и последняя буква; повторное нажатие снимает выбор', () => {
    const selection = setup()
    const tap = (row: number, col: number) => {
      selection.onPointerDown(at(row, col))
      selection.onPointerUp(at(row, col))
    }
    tap(2, 1)
    tap(2, 1)
    expect(selection.anchorCell.value).toBeNull()
    tap(2, 1)
    tap(5, 7)
    expect(onSelect).not.toHaveBeenCalled()
    expect(selection.anchorCell.value).toEqual({ row: 5, col: 7 })
    tap(5, 2)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ startRow: 5, startCol: 7, endRow: 5, endCol: 2 })
  })

  it('с клавиатуры: Enter на двух буквах, Escape отменяет', () => {
    const selection = setup()
    const press = (row: number, col: number, key: string) => selection.onCellKeydown(row, col, new KeyboardEvent('keydown', { key }))
    press(0, 0, 'Enter')
    press(0, 0, 'Escape')
    expect(selection.anchorCell.value).toBeNull()
    press(0, 0, 'Enter')
    press(0, 3, ' ')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ startRow: 0, startCol: 0, endRow: 0, endCol: 3 })
  })

  it('прерванный жест, второй палец и закончившееся время слово не отправляют', () => {
    const selection = setup()
    selection.onPointerDown(at(2, 1))
    selection.onPointerMove(at(2, 4))
    selection.onPointerUp(at(2, 4, 2))
    selection.onPointerCancel(at(2, 4))
    selection.onPointerDown(at(2, 1))
    selection.onPointerMove(at(2, 4))
    disabled.value = true
    selection.onPointerUp(at(2, 4))
    expect(onSelect).not.toHaveBeenCalled()
  })
})
