// Монтаж интро: какая часть сцены идёт в каждый момент. Счёт кадров — как в исходниках Blender
import { smooth } from './timing'

export const HOURGLASS_UNTIL = 1.1
export const RISE_FROM = 0.9
const FALL_FROM = 2
const FINALE_FROM = 5.35
const FINALE_FRAME = 145
// Волна идёт в прежнем темпе, превращения построек — медленнее: их нужно успеть рассмотреть
export const WAVE_SECONDS = 7.35
// Паровоз собран чуть раньше волны: его нужно успеть рассмотреть
const BUILT_SECONDS = 6.95
// Труба к этому времени уже насыпана
export const SMOKE = { from: 6.72, puffs: 5, every: 0.18 } as const
// К появлению карточки ветер стихает: последний кадр обязан совпасть с фоном игры
const CALM = { from: 7.5, until: 8.2 } as const
const LAST_FRAME = 266
const CLOCK_FPS = 30
const WAVE_FPS = 49
const DOLLY_FRAMES = 143

// Кадр, с которого песок одной постройки уходит в следующую
export const ROUTE_STARTS = [8, 78, 148] as const
const ROUTE_FROM = [1, 75, FINALE_FRAME] as const
export const WAVE_FROM = 212
const FALL_FPS = (FINALE_FRAME - 1) / (FINALE_FROM - FALL_FROM)
const FINALE_FPS = (WAVE_FROM - FINALE_FRAME) / (BUILT_SECONDS - FINALE_FROM)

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
  wind: number
  isEmpty: boolean
}

export function momentAt(seconds: number): Moment {
  const clock = seconds < HOURGLASS_UNTIL ? 1 + seconds * CLOCK_FPS : null
  const mix = Math.min(1, Math.max(0, (seconds - RISE_FROM) / (HOURGLASS_UNTIL - RISE_FROM)))
  const wind = 1 - smooth(CALM.from, CALM.until, seconds)
  if (seconds < FALL_FROM) {
    return { clock, mix, rise: 1 + Math.max(0, seconds - RISE_FROM) * CLOCK_FPS, route: 0, frame: 1, dolly: 0, wind, isEmpty: false }
  }
  if (seconds < FINALE_FROM) {
    const frame = 1 + (seconds - FALL_FROM) * FALL_FPS
    return { clock, mix, rise: null, route: frame >= ROUTE_FROM[1] ? 1 : 0, frame, dolly: Math.min(1, (frame - 1) / DOLLY_FRAMES), wind, isEmpty: false }
  }
  const frame = seconds < WAVE_SECONDS ? Math.min(WAVE_FROM, FINALE_FRAME + (seconds - FINALE_FROM) * FINALE_FPS) : WAVE_FROM + (seconds - WAVE_SECONDS) * WAVE_FPS
  return { clock, mix, rise: null, route: 2, frame, dolly: 1, wind, isEmpty: frame >= LAST_FRAME }
}
