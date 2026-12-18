import { onMounted, onUnmounted, type Ref, shallowRef } from 'vue'
import { useFrameLoop } from './useFrameLoop'

const GAZE_EASING = 0.12
const HEAD_CENTER = { x: 255, y: 288 }
const GAZE_REACH = 260
const GAZE_SETTLE_EPSILON = 0.001

type GazeTarget = Readonly<Ref<SVGGraphicsElement | null>>
type PauseState = Readonly<Ref<boolean>>

export interface Point {
  x: number
  y: number
}

export const NO_GAZE: Point = { x: 0, y: 0 }

// Вблизи головы взгляд слабее, дальше reach — упирается в край
export function aimAt(head: Point, target: Point, reach: number): Point {
  const dx = target.x - head.x
  const dy = target.y - head.y
  const distance = Math.hypot(dx, dy) || 1
  const k = Math.min(distance / reach, 1) / distance
  return { x: dx * k, y: dy * k }
}

export function easeGaze(current: Point, goal: Point, isReducedMotion: boolean): Point {
  const ease = isReducedMotion ? 1 : GAZE_EASING
  return {
    x: current.x + (goal.x - current.x) * ease,
    y: current.y + (goal.y - current.y) * ease,
  }
}

// Курсор в координатах SVG; null — курсор ушёл со страницы или окно потеряло фокус
export function useSvgPointer(svg: GazeTarget, isPaused?: PauseState) {
  let pointer: Point | null = null

  function onMove(event: PointerEvent) {
    if (isPaused?.value) return
    const ctm = svg.value?.getScreenCTM()
    if (!ctm) return
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse())
    pointer = { x: point.x, y: point.y }
  }

  function reset() {
    pointer = null
  }

  onMounted(() => {
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('blur', reset)
    document.documentElement.addEventListener('mouseleave', reset)
  })

  onUnmounted(() => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('blur', reset)
    document.documentElement.removeEventListener('mouseleave', reset)
  })

  return () => pointer
}

export function useNatGaze(target: GazeTarget, isPaused: PauseState, followsCursor: boolean) {
  const gaze = shallowRef(NO_GAZE)
  if (!followsCursor) return gaze

  const getPointer = useSvgPointer(target, isPaused)
  const loop = useFrameLoop(() => {
    const pointer = getPointer()
    const goal = pointer ? aimAt(HEAD_CENTER, pointer, GAZE_REACH) : NO_GAZE
    const next = easeGaze(gaze.value, goal, loop.isReducedMotion())
    if (Math.abs(next.x - gaze.value.x) < GAZE_SETTLE_EPSILON && Math.abs(next.y - gaze.value.y) < GAZE_SETTLE_EPSILON) return
    gaze.value = next
  }, { isAlwaysOn: true })
  return gaze
}
