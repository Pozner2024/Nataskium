import { onScopeDispose, ref, watch, type Ref } from 'vue'

const DRAG_THRESHOLD_PX = 8
const PRIMARY_BUTTON = 0
const CLICK_SUPPRESS_RESET_MS = 0

export type Point = { x: number; y: number }
type Rect = { top: number; right: number; bottom: number; left: number }

export type LetterDragSource = { letterIndex: number; fromSlot: number | null }
export type LetterDropTarget = { kind: 'slot'; index: number } | { kind: 'bank' }

export type DraggedLetter = LetterDragSource & {
  offset: Point
  width: number
}

type Press = { source: LetterDragSource; pointerId: number; start: Point; offset: Point; width: number }

type DragOptions = {
  bank: Readonly<Ref<HTMLElement | null>>
  slots: () => readonly (HTMLElement | null)[]
  isLocked: Readonly<Ref<boolean>>
  onDrop: (source: LetterDragSource, target: LetterDropTarget | null) => void
}

function rectOf(element: HTMLElement | null): Rect | null {
  if (!element) return null
  const { top, right, bottom, left } = element.getBoundingClientRect()
  return { top, right, bottom, left }
}

function contains(rect: Rect, point: Point): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function preventTouchScroll(event: TouchEvent): void {
  if (event.cancelable) event.preventDefault()
}

export function useAnagramDrag(options: DragOptions) {
  const dragged = ref<DraggedLetter | null>(null)
  const pointer = ref<Point>({ x: 0, y: 0 })
  const over = ref<LetterDropTarget | null>(null)
  let press: Press | null = null
  let cachedBank: Rect | null = null
  let cachedSlots: (Rect | null)[] = []
  let suppressClick = false

  function measureTargets(): void {
    cachedBank = rectOf(options.bank.value)
    cachedSlots = options.slots().map(rectOf)
  }

  function updateOver(): void {
    for (let index = 0; index < cachedSlots.length; index++) {
      const rect = cachedSlots[index]
      if (rect && contains(rect, pointer.value)) {
        over.value = { kind: 'slot', index }
        return
      }
    }
    if (cachedBank && contains(cachedBank, pointer.value)) {
      over.value = { kind: 'bank' }
      return
    }
    over.value = null
  }

  function removeListeners(): void {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', finish)
    window.removeEventListener('blur', finish)
    window.removeEventListener('touchmove', preventTouchScroll)
  }

  function finish(): void {
    removeListeners()
    cachedBank = null
    cachedSlots = []
    press = null
    dragged.value = null
    over.value = null
  }

  function lift(): void {
    if (press === null) return
    dragged.value = { ...press.source, offset: press.offset, width: press.width }
    measureTargets()
    window.addEventListener('touchmove', preventTouchScroll, { passive: false })
    updateOver()
  }

  function onMove(event: PointerEvent): void {
    if (press === null || event.pointerId !== press.pointerId) return
    pointer.value = { x: event.clientX, y: event.clientY }
    if (dragged.value === null) {
      if (Math.hypot(pointer.value.x - press.start.x, pointer.value.y - press.start.y) < DRAG_THRESHOLD_PX) return
      lift()
    }
    event.preventDefault()
    updateOver()
  }

  function onUp(event: PointerEvent): void {
    if (press === null || event.pointerId !== press.pointerId) return
    const source = dragged.value
    const target = over.value
    finish()
    if (source === null) return
    suppressClick = true
    setTimeout(() => {
      suppressClick = false
    }, CLICK_SUPPRESS_RESET_MS)
    options.onDrop({ letterIndex: source.letterIndex, fromSlot: source.fromSlot }, target)
  }

  function startPress(event: PointerEvent, source: LetterDragSource): void {
    if (options.isLocked.value || press !== null) return
    if (event.pointerType === 'mouse' && event.button !== PRIMARY_BUTTON) return
    const chip = event.currentTarget instanceof HTMLElement ? event.currentTarget.getBoundingClientRect() : null
    press = {
      source,
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      offset: chip ? { x: event.clientX - chip.left, y: event.clientY - chip.top } : { x: 0, y: 0 },
      width: chip?.width ?? 0,
    }
    pointer.value = press.start
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('blur', finish)
  }

  function consumeClick(): boolean {
    if (!suppressClick) return false
    suppressClick = false
    return true
  }

  watch(options.isLocked, (locked) => {
    if (locked) finish()
  })

  onScopeDispose(finish)

  return { dragged, pointer, over, startPress, consumeClick }
}
