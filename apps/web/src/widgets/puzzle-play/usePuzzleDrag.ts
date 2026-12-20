import { inject, onScopeDispose, ref, type Ref } from 'vue'
import { PLAYER_SCROLL_KEY } from '@/features/play-session'

const DRAG_THRESHOLD_PX = 7
const SCROLL_EDGE_PX = 64
const SCROLL_STEP_PX = 10

type Press = { pointerId: number; index: number; x: number; y: number }

export function usePuzzleDrag(
  board: Readonly<Ref<SVGSVGElement | null>>,
  select: (piece: number) => void,
  place: (slot: number) => void,
) {
  const scroller = inject(PLAYER_SCROLL_KEY, null)
  const ghost = ref<{ index: number; x: number; y: number; width: number } | null>(null)
  const over = ref<number | null>(null)
  let press: Press | null = null
  let frame = 0
  let scrollEdgeY: number | null = null
  let dragged = false

  function targetAt(x: number, y: number) {
    const target = document.elementFromPoint(x, y)
    if (!(target instanceof SVGPathElement) || !board.value?.contains(target)) return null
    return target.dataset.index === undefined ? null : Number(target.dataset.index)
  }

  function canAutoScroll() {
    const container = scroller?.value
    const point = ghost.value
    // На низком экране верх поля может быть за полосой проигрывателя.
    return Boolean(container && point && scrollEdgeY !== null && container.scrollTop > 0 && point.y < scrollEdgeY)
  }

  function stopScroll() {
    if (!frame) return
    cancelAnimationFrame(frame)
    frame = 0
  }

  function scroll() {
    frame = 0
    const container = scroller?.value
    const point = ghost.value
    if (!container || !point || !canAutoScroll()) return
    container.scrollTop -= SCROLL_STEP_PX
    over.value = targetAt(point.x, point.y)
    if (canAutoScroll()) frame = requestAnimationFrame(scroll)
  }

  function syncScroll() {
    if (canAutoScroll()) {
      if (!frame) frame = requestAnimationFrame(scroll)
    } else {
      stopScroll()
    }
  }

  function start(event: PointerEvent, index: number) {
    if (press || !event.isPrimary || event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return
    dragged = false
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      return
    }
    press = { pointerId: event.pointerId, index, x: event.clientX, y: event.clientY }
  }

  function move(event: PointerEvent) {
    if (!press || event.pointerId !== press.pointerId) return
    const { clientX: x, clientY: y } = event
    if (!ghost.value) {
      if (Math.hypot(x - press.x, y - press.y) < DRAG_THRESHOLD_PX) return
      if (!(event.currentTarget instanceof HTMLElement)) return
      dragged = true
      select(press.index)
      const container = scroller?.value
      scrollEdgeY = container ? container.getBoundingClientRect().top + SCROLL_EDGE_PX : null
      ghost.value = { index: press.index, x, y, width: event.currentTarget.offsetWidth }
    }
    ghost.value.x = x
    ghost.value.y = y
    over.value = targetAt(x, y)
    syncScroll()
  }

  function cancel() {
    stopScroll()
    scrollEdgeY = null
    press = null
    ghost.value = null
    over.value = null
  }

  function end(event: PointerEvent) {
    if (!press || event.pointerId !== press.pointerId) return
    const target = ghost.value && targetAt(event.clientX, event.clientY)
    cancel()
    if (target !== null) place(target)
  }

  // После pointerup браузер может отправить click на захватившую указатель кнопку.
  function isDragClick(event: MouseEvent) {
    return event.detail !== 0 && dragged
  }

  onScopeDispose(cancel)
  return { ghost, over, start, move, cancel, end, isDragClick }
}
