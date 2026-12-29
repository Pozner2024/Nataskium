// Монтаж интро: какая часть сцены идёт в каждый момент. Счёт кадров — как в исходниках Blender
export const HOURGLASS_UNTIL = 1.1
export const RISE_FROM = 0.9
const FALL_FROM = 2
const FINALE_FROM = 5.5
const FINALE_FRAME = 145
// Волна идёт в прежнем темпе, превращения построек — медленнее: их нужно успеть рассмотреть
const WAVE_SECONDS = 7.25
const LAST_FRAME = 266
const CLOCK_FPS = 30
const WAVE_FPS = 46
const DOLLY_FRAMES = 143

// Кадр, с которого песок одной постройки уходит в следующую
export const ROUTE_STARTS = [8, 78, 148] as const
const ROUTE_FROM = [1, 75, FINALE_FRAME] as const
export const WAVE_FROM = 212
const FALL_FPS = (FINALE_FRAME - 1) / (FINALE_FROM - FALL_FROM)
const FINALE_FPS = (WAVE_FROM - FINALE_FRAME) / (WAVE_SECONDS - FINALE_FROM)

export type Moment = {
  // Кадр часов; null — часов в кадре уже нет
  clock: number | null
  // Видимость песка поверх часов при смене кадра
  mix: number
  // Насыпается первая пирамида
  rise: number | null
  route: number
  frame: number
  dolly: number
  isEmpty: boolean
}

export function momentAt(seconds: number): Moment {
  const clock = seconds < HOURGLASS_UNTIL ? 1 + seconds * CLOCK_FPS : null
  const mix = Math.min(1, Math.max(0, (seconds - RISE_FROM) / (HOURGLASS_UNTIL - RISE_FROM)))
  if (seconds < FALL_FROM) {
    return { clock, mix, rise: 1 + Math.max(0, seconds - RISE_FROM) * CLOCK_FPS, route: 0, frame: 1, dolly: 0, isEmpty: false }
  }
  if (seconds < FINALE_FROM) {
    const frame = 1 + (seconds - FALL_FROM) * FALL_FPS
    return { clock, mix, rise: null, route: frame >= ROUTE_FROM[1] ? 1 : 0, frame, dolly: Math.min(1, (frame - 1) / DOLLY_FRAMES), isEmpty: false }
  }
  const frame = seconds < WAVE_SECONDS ? FINALE_FRAME + (seconds - FINALE_FROM) * FINALE_FPS : WAVE_FROM + (seconds - WAVE_SECONDS) * WAVE_FPS
  return { clock, mix, rise: null, route: 2, frame, dolly: 1, isEmpty: frame >= LAST_FRAME }
}
