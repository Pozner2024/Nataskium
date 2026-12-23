import { nextTick, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { autoScrollStep, exceedsThreshold, type DragPoint, type ScrollZone } from './dragGeometry'

// Сдвиг пальца до начала перетаскивания: меньше — это тап
const DRAG_THRESHOLD_PX = 8
// Полоса у края, где работает автопрокрутка, и её наибольшая скорость за кадр
const AUTO_SCROLL_EDGE_PX = 64
const AUTO_SCROLL_MAX_STEP_PX = 18
const PRIMARY_BUTTON = 0
// Сбросить после click текущего жеста: браузер шлёт его в той же задаче, что и pointerup
const CLICK_SUPPRESS_RESET_MS = 0

// Точка захвата внутри плитки и её размер: плитка в руке не прыгает под пальцем
type Grip = { offset: DragPoint; width: number }
type Press<Source> = { source: Source; pointerId: number; start: DragPoint; grip: Grip }

type PointerDragOptions<Source, Target, Targets> = {
  isLocked: Readonly<Ref<boolean>>
  // Границы целей: снимаются при подъёме, прокрутке и изменении размера окна
  measure: () => Targets
  hitTest: (point: DragPoint, targets: Targets) => Target | null
  autoScroll?: {
    // null — листается window
    container: () => HTMLElement | null
    // null — под этой точкой прокрутки нет
    zone: (container: HTMLElement | null, targets: Targets, point: DragPoint) => ScrollZone | null
  }
  onLift?: (source: Source) => void
  onDrop: (source: Source, target: Target | null) => void
}

export function windowOrElementBottom(container: HTMLElement | null): number {
  return container ? container.getBoundingClientRect().bottom : window.innerHeight
}

function preventTouchScroll(event: TouchEvent): void {
  if (event.cancelable) event.preventDefault()
}

function gripOf(event: PointerEvent): Grip {
  if (!(event.currentTarget instanceof HTMLElement)) return { offset: { x: 0, y: 0 }, width: 0 }
  const { left, top, width } = event.currentTarget.getBoundingClientRect()
  return { offset: { x: event.clientX - left, y: event.clientY - top }, width }
}

// Перетаскивание на Pointer Events. Слушатели — на window: исходная плитка может исчезнуть из DOM посреди жеста
export function usePointerDrag<Source extends object, Target, Targets>(options: PointerDragOptions<Source, Target, Targets>) {
  const dragged = shallowRef<(Source & Grip) | null>(null)
  const pointer = ref<DragPoint>({ x: 0, y: 0 })
  const over = shallowRef<Target | null>(null)
  let press: Press<Source> | null = null
  let frame: number | null = null
  let targets: Targets | null = null
  let isAutoScrolling = false
  // После отпускания браузер шлёт click по плитке: это не тап, выбор не включаем
  let suppressClick = false

  function updateOver(): void {
    if (targets !== null) over.value = options.hitTest(pointer.value, targets)
  }

  function remeasure(): void {
    if (dragged.value === null) return
    targets = options.measure()
    updateOver()
  }

  function onViewportChange(): void {
    if (!isAutoScrolling) remeasure()
  }

  function scrollStep(container: HTMLElement | null): number {
    if (targets === null) return 0
    const zone = options.autoScroll?.zone(container, targets, pointer.value) ?? null
    return zone === null ? 0 : autoScrollStep(pointer.value.y, zone, AUTO_SCROLL_EDGE_PX, AUTO_SCROLL_MAX_STEP_PX)
  }

  // Палец может стоять, пока страница едет: при реальном скролле обновляем границы и цель
  function scrollFrame(): void {
    frame = null
    if (dragged.value === null) return
    const container = options.autoScroll?.container() ?? null
    const step = scrollStep(container)
    if (step !== 0) {
      const position = () => (container ? container.scrollTop : window.scrollY)
      const before = position()
      isAutoScrolling = true
      try {
        ;(container ?? window).scrollBy(0, step)
      } finally {
        isAutoScrolling = false
      }
      if (position() !== before) remeasure()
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

  // Плитка возвращается туда, откуда её взяли
  function cancel(): void {
    removeListeners()
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    targets = null
    press = null
    dragged.value = null
    over.value = null
  }

  function lift({ source, grip }: Press<Source>): void {
    dragged.value = { ...source, ...grip }
    options.onLift?.(source)
    remeasure()
    window.addEventListener('touchmove', preventTouchScroll, { passive: false })
    window.addEventListener('scroll', onViewportChange, { passive: true, capture: true })
    window.addEventListener('resize', onViewportChange, { passive: true })
    void nextTick(remeasure)
    if (options.autoScroll) frame = requestAnimationFrame(scrollFrame)
  }

  function onMove(event: PointerEvent): void {
    if (press === null || event.pointerId !== press.pointerId) return
    pointer.value = { x: event.clientX, y: event.clientY }
    if (dragged.value === null) {
      if (!exceedsThreshold(press.start, pointer.value, DRAG_THRESHOLD_PX)) return
      lift(press)
    }
    event.preventDefault()
    updateOver()
  }

  function onUp(event: PointerEvent): void {
    if (press === null || event.pointerId !== press.pointerId) return
    const source = dragged.value === null ? null : press.source
    const target = over.value
    cancel()
    if (source === null) return
    suppressClick = true
    setTimeout(() => {
      suppressClick = false
    }, CLICK_SUPPRESS_RESET_MS)
    options.onDrop(source, target)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && dragged.value !== null) cancel()
  }

  function startPress(event: PointerEvent, source: Source): void {
    if (options.isLocked.value || press !== null) return
    if (event.pointerType === 'mouse' && event.button !== PRIMARY_BUTTON) return
    const start = { x: event.clientX, y: event.clientY }
    press = { source, pointerId: event.pointerId, start, grip: gripOf(event) }
    pointer.value = start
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

  // Время вышло или идёт проверка — плитка в руке возвращается на место
  watch(options.isLocked, (locked) => {
    if (locked) cancel()
  })

  onScopeDispose(cancel)

  return { dragged, pointer, over, startPress, consumeClick, cancel }
}
