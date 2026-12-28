// Камера: от общего плана лаборатории до грани крупного кристалла. Чистая функция времени
import { FLOOR, type Crystal, type Vec } from './crystals'
import { smooth } from './timing'

export type Camera = { eye: Vec; target: Vec; tan: number; focus: number; blur: number }
type Key = { at: number; eye: Vec; target: Vec; blur: number }

const KEYS: Key[] = [
  { at: 0, eye: [0, -27.5, 9.6], target: [0.3, 2, 3.6], blur: 0.5 },
  { at: 1.5, eye: [0.1, -24.5, 9.8], target: [0.3, 1.2, 2.9], blur: 0.6 },
  { at: 3, eye: [-0.6, -17, 9], target: [0.6, 0.2, 1.4], blur: 0.8 },
  { at: 4.5, eye: [-2, -13.4, 6], target: [0.7, 0, 1.7], blur: 0.9 },
  { at: 5.4, eye: [-3.4, -8.6, 2.75], target: [0.4, 0, 1.5], blur: 1 },
  { at: 6.4, eye: [-1.2, -6.3, 1.7], target: [1.6, -0.4, 1.75], blur: 1 },
]
const APPROACH = { from: 6.4, until: 7.7 }
const LANDSCAPE_TAN = 0.27
const PORTRAIT_WIDTH_TAN = 0.26

// Сплайн Эрмита по неравномерным ключам: скорость не рвётся
function along(seconds: number, pick: (key: Key) => number): number {
  const last = KEYS.length - 1
  if (seconds <= 0) return pick(KEYS[0]!)
  if (seconds >= KEYS[last]!.at) return pick(KEYS[last]!)
  const i = KEYS.findIndex((key) => key.at > seconds) - 1
  const slope = (k: number) => (k <= 0 || k >= last ? 0 : (pick(KEYS[k + 1]!) - pick(KEYS[k - 1]!)) / (KEYS[k + 1]!.at - KEYS[k - 1]!.at))
  const span = KEYS[i + 1]!.at - KEYS[i]!.at
  const t = (seconds - KEYS[i]!.at) / span
  return (2 * t ** 3 - 3 * t ** 2 + 1) * pick(KEYS[i]!) + (t ** 3 - 2 * t ** 2 + t) * span * slope(i) + (3 * t ** 2 - 2 * t ** 3) * pick(KEYS[i + 1]!) + (t ** 3 - t ** 2) * span * slope(i + 1)
}

export function cameraAt(seconds: number, aspect: number, hero: Crystal): Camera {
  const vector = (of: (key: Key) => Vec): Vec => [0, 1, 2].map((k) => along(seconds, (key) => of(key)[k]!)) as Vec
  const [eye, target] = [vector((key) => key.eye), vector((key) => key.target)]
  // На узком экране крупный кристалл держится в середине, а не на трети кадра
  const narrow = smooth(1.2, 0.6, aspect) * smooth(1.5, 4, seconds)
  target[0] += (hero.at[0] - target[0]) * narrow
  const tan = Math.max(LANDSCAPE_TAN, PORTRAIT_WIDTH_TAN / aspect)
  const part = smooth(APPROACH.from, APPROACH.until, seconds)
  const centre = hero.face.centre.map((value, k) => value * hero.radius + [...hero.at, FLOOR][k]!) as Vec
  // Ближе, чем вписанный круг грани делить на угол до края экрана, — и грань закрывает весь кадр
  const near = (0.8 * hero.face.inner * hero.radius) / (tan * Math.hypot(1, aspect))
  const last = centre.map((value, k) => value + hero.face.normal[k]! * near) as Vec
  const mix = (a: Vec, b: Vec) => a.map((value, k) => value + (b[k]! - value) * part) as Vec
  const [from, to] = [mix(eye, last), mix(target, centre)]
  return { eye: from, target: to, tan, focus: Math.hypot(...from.map((value, k) => value - to[k]!)), blur: along(seconds, (key) => key.blur) }
}