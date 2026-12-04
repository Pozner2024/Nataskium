import { nextTick, onScopeDispose, ref, watch, type Ref } from 'vue'

const DRAG_THRESHOLD_PX = 8
const AUTO_SCROLL_EDGE_PX = 64
const AUTO_SCROLL_MAX_STEP_PX = 18
const PRIMARY_BUTTON = 0
const CLICK_SUPPRESS_RESET_MS = 0

export type Point = { x: number; y: number }
type Rect = { top: number; right: number; bottom: number; left: number }

export type DragSource = { item: number; fromGroup: number | null }
export type DropTarget = { kind: 'tray' } | { kind: 'group'; index: number }

export type DraggedCard = DragSource & {
  offset: Point
  width: number
}

type Press = { source: DragSource; pointerId: number; start: Point; offset: Point; width: number }

type DragOptions = {
  tray: Readonly<Ref<HTMLElement | null>>
  scrollContainer?: Readonly<Ref<HTMLElement | null>> | null
  groups: () => readonly (HTMLElement | null)[]
  isLocked: Readonly<Ref<boolean>>
  onLift: (source: DragSource) => void
  onDrop: (source: DragSource, target: DropTarget | null) => void
}

function rectOf(element: HTMLElement | null): Rect | null {
  if (!element) return null
  const { top, right, bottom, left } = element.getBoundingClientRect()
  return { top, right, bottom, left }
}

function visibleRectOf(element: HTMLElement | null): Rect | null {
  const rect = rectOf(element)
  return rect && rect.right > rect.left && rect.bottom > rect.top ? rect : null
}

function contains(rect: Rect, point: Point): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function exceedsThreshold(start: Point, current: Point, threshold: number): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) >= threshold
}

function hitTarget(point: Point, tray: Rect | null, groups: readonly (Rect | null)[]): DropTarget | null {
  for (let index = 0; index < groups.length; index++) {
    const rect = groups[index]
    if (rect && contains(rect, point)) return { kind: 'group', index }
  }
  if (tray && contains(tray, point)) return { kind: 'tray' }
  return null
}

function autoScrollStep(y: number, top: number, bottom: number): number {
  if (y < top + AUTO_SCROLL_EDGE_PX) {
    const ratio = Math.min(1, Math.max(0, (top + AUTO_SCROLL_EDGE_PX - y) / AUTO_SCROLL_EDGE_PX))
    return -Math.round(ratio * AUTO_SCROLL_MAX_STEP_PX)
  }
  if (y > bottom - AUTO_SCROLL_EDGE_PX) {
    const ratio = Math.min(1, Math.max(0, (y - (bottom - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX))
    return Math.round(ratio * AUTO_SCROLL_MAX_STEP_PX)
  }
  return 0
}

function preventTouchScroll(event: TouchEvent): void {
  if (event.cancelable) event.preventDefault()
}

export function useGroupSortDrag(options: DragOptions) {
  const dragged = ref<DraggedCard | null>(null)
  const pointer = ref<Point>({ x: 0, y: 0 })
  const over = ref<DropTarget | null>(null)
  let press: Press | null = null
  let frame: number | null = null
  let cachedTray: Rect | null = null
  let cachedGroups: (Rect | null)[] = []
  let isAutoScrolling = false
  let suppressClick = false

  function measureTargets(): void {
    cachedTray = visibleRectOf(options.tray.value)
    cachedGroups = options.groups().map(rectOf)
  }

  function updateOver(): void {
    over.value = hitTarget(pointer.value, cachedTray, cachedGroups)
  }

  function onViewportChange(): void {
    if (isAutoScrolling || dragged.value === null) return
    measureTargets()
    updateOver()
  }

  function scrollFrame(): void {
    frame = null
    if (dragged.value === null) return
    const container = options.scrollContainer?.value ?? null
    const zoneTop = container ? container.getBoundingClientRect().top : 0
    const zoneBottom = container ? container.getBoundingClientRect().bottom : window.innerHeight
    const step = autoScrollStep(pointer.value.y, zoneTop, zoneBottom)
    if (step !== 0) {
      isAutoScrolling = true
      const before = container ? container.scrollTop : window.scrollY
      try {
        ;(container ?? window).scrollBy(0, step)
      } finally {
        isAutoScrolling = false
      }
      const after = container ? container.scrollTop : window.scrollY
      if (after !== before) {
        measureTargets()
        updateOver()
      }
    }
    frame = requestAnimationFrame(scrollFrame)
  }

  function removeListeners(): void {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('blur', cancel)
    window.removeEventListener('keydown', onKeydown)
    window.removeEventListener('touchmove', preventTouchScroll)
    window.removeEventListener('scroll', onViewportChange, { capture: true })
    window.removeEventListener('resize', onViewportChange)
  }

  function finish(): void {
    removeListeners()
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    isAutoScrolling = false
    cachedTray = null
    cachedGroups = []
    press = null
    dragged.value = null
    over.value = null
  }

  function cancel(): void {
    finish()
  }

  function lift(): void {
    if (press === null) return
    dragged.value = { ...press.source, offset: press.offset, width: press.width }
    options.onLift(press.source)
    measureTargets()
    window.addEventListener('touchmove', preventTouchScroll, { passive: false })
    window.addEventListener('scroll', onViewportChange, { passive: true, capture: true })
    window.addEventListener('resize', onViewportChange, { passive: true })
    updateOver()
    void nextTick(() => {
      if (dragged.value === null) return
      measureTargets()
      updateOver()
    })
    frame = requestAnimationFrame(scrollFrame)
  }

  function onMove(event: PointerEvent): void {
    if (press === null || event.pointerId !== press.pointerId) return
    pointer.value = { x: event.clientX, y: event.clientY }
    if (dragged.value === null) {
      if (!exceedsThreshold(press.start, pointer.value, DRAG_THRESHOLD_PX)) return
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
    options.onDrop({ item: source.item, fromGroup: source.fromGroup }, target)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && dragged.value !== null) cancel()
  }

  function startPress(event: PointerEvent, source: DragSource): void {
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
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', onKeydown)
  }

  function consumeClick(): boolean {
    if (!suppressClick) return false
    suppressClick = false
    return true
  }

  watch(options.isLocked, (locked) => {
    if (locked) cancel()
  })

  onScopeDispose(finish)

  return { dragged, pointer, over, startPress, consumeClick, cancel }
}
