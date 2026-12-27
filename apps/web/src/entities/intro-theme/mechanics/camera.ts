import { smooth } from './motion'

// Камера обходит композицию по дуге. Кадр задан половинами ширины и высоты, поэтому цепочка помещается в любые пропорции экрана
type Shot = { time: number; azimuth: number; elevation: number; x: number; y: number; halfWidth: number; halfHeight: number }

// Широкий экран: камера держится ближе к механизму, который сейчас работает
const CLOSE: Shot[] = [
  { time: 0, azimuth: 0.42, elevation: 0.15, x: -0.75, y: 2.95, halfWidth: 3.6, halfHeight: 2.1 },
  { time: 1.65, azimuth: 0.33, elevation: 0.18, x: -0.65, y: 3.12, halfWidth: 3.14, halfHeight: 1.85 },
  { time: 3.7, azimuth: 0.12, elevation: 0.125, x: 1.08, y: 2.45, halfWidth: 3.44, halfHeight: 2.1 },
  { time: 5.1, azimuth: -0.095, elevation: 0.057, x: -0.45, y: 2.3, halfWidth: 3.7, halfHeight: 2.45 },
  { time: 9, azimuth: -0.16, elevation: 0.075, x: 0.12, y: 2.38, halfWidth: 4.7, halfHeight: 2.75 },
]
// Остальные экраны: вся цепочка в кадре с начала до конца
const WHOLE: Shot[] = [
  { time: 0, azimuth: -0.3, elevation: 0.16, x: 0, y: 2.35, halfWidth: 4.8, halfHeight: 3.02 },
  { time: 3.7, azimuth: -0.53, elevation: 0.12, x: 0.05, y: 2.35, halfWidth: 4.6, halfHeight: 3.12 },
  { time: 5.1, azimuth: -0.41, elevation: 0.075, x: 0.05, y: 2.36, halfWidth: 4.6, halfHeight: 3.02 },
  { time: 9, azimuth: -0.24, elevation: 0.08, x: 0.1, y: 2.36, halfWidth: 4.75, halfHeight: 2.8 },
]
const KEYS = ['azimuth', 'elevation', 'x', 'y', 'halfWidth', 'halfHeight'] as const
const VERTICAL_TANGENT = 0.24
// На узком экране угол обзора шире: иначе камера уходит далеко и сцена становится плоской
const MIN_HORIZONTAL_TANGENT = 0.19
// На вертикальном телефоне в финале камера опускается: лампа поднимается над карточкой задания
const PORTRAIT_DROP = 2.9
// Там же камера смотрит сбоку: длинная цепочка уходит в глубину, и механизмы на узком экране крупнее
const PORTRAIT_AZIMUTH = -0.42
const PORTRAIT_SCALE = 0.79
const PORTRAIT_SHIFT = -0.45
const PORTRAIT_ASPECT = 0.65
const LANDSCAPE_ASPECT = 1

// Крупный план только около 16:9: планшету не хватает ширины, телефону на боку — размера
function closeness(aspect: number): number {
  return smooth(1.45, 1.7, aspect) * (1 - smooth(1.85, 2.05, aspect))
}

export type Vec3 = [number, number, number]

// Кубический сплайн с нулевой скоростью на концах: камера трогается и останавливается без рывка
function shotAt(shots: Shot[], time: number): Shot {
  const last = shots.length - 1
  const clamped = Math.min(Math.max(time, 0), shots[last]!.time)
  let index = 0
  while (index < last - 1 && clamped > shots[index + 1]!.time) index++
  const from = shots[index]!
  const to = shots[index + 1]!
  const span = to.time - from.time
  const t = (clamped - from.time) / span
  const shot = { ...from, time: clamped }
  for (const key of KEYS) {
    const slope = (at: number) => {
      if (at === 0 || at === last) return 0
      const before = shots[at - 1]!
      const after = shots[at + 1]!
      return (after[key] - before[key]) / (after.time - before.time)
    }
    shot[key] =
      (1 + 2 * t) * (1 - t) ** 2 * from[key] +
      t * (1 - t) ** 2 * span * slope(index) +
      t * t * (3 - 2 * t) * to[key] +
      t * t * (t - 1) * span * slope(index + 1)
  }
  return shot
}

export type Camera = { eye: Vec3; right: Vec3; up: Vec3; forward: Vec3; tangent: [number, number] }

export function cameraAt(time: number, aspect: number): Camera {
  const close = shotAt(CLOSE, time)
  const shot = shotAt(WHOLE, time)
  const share = closeness(aspect)
  for (const key of KEYS) shot[key] += (close[key] - shot[key]) * share
  const portrait = Math.min(1, Math.max(0, (LANDSCAPE_ASPECT - aspect) / (LANDSCAPE_ASPECT - PORTRAIT_ASPECT)))
  const { elevation, halfHeight } = shot
  const azimuth = shot.azimuth + PORTRAIT_AZIMUTH * portrait
  const halfWidth = shot.halfWidth * (1 + (PORTRAIT_SCALE - 1) * portrait)
  const x = shot.x + PORTRAIT_SHIFT * portrait
  const y = shot.y - PORTRAIT_DROP * portrait * smooth(WHOLE[2]!.time, WHOLE[3]!.time, time)
  const horizontal = Math.max(VERTICAL_TANGENT * aspect, MIN_HORIZONTAL_TANGENT)
  const vertical = horizontal / aspect
  const distance = Math.max(halfWidth / horizontal, halfHeight / vertical)
  const forward: Vec3 = [
    -Math.sin(azimuth) * Math.cos(elevation),
    -Math.sin(elevation),
    -Math.cos(azimuth) * Math.cos(elevation),
  ]
  const right: Vec3 = [Math.cos(azimuth), 0, -Math.sin(azimuth)]
  const up: Vec3 = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ]
  return {
    eye: [x - forward[0] * distance, y - forward[1] * distance, -forward[2] * distance],
    right,
    up,
    forward,
    tangent: [horizontal, vertical],
  }
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

// Экранные координаты точки: −1…1 по обеим осям
export function project(camera: Camera, point: Vec3): { x: number; y: number } {
  const offset: Vec3 = [point[0] - camera.eye[0], point[1] - camera.eye[1], point[2] - camera.eye[2]]
  const depth = dot(offset, camera.forward)
  return { x: dot(offset, camera.right) / depth / camera.tangent[0], y: dot(offset, camera.up) / depth / camera.tangent[1] }
}

const NEAR = 1
const FAR = 60

// Матрица вида и проекции по столбцам, как ждёт WebGL
export function cameraMatrix({ eye, right, up, forward, tangent }: Camera): number[] {
  const rows = [
    [...right.map((value) => value / tangent[0]), -dot(right, eye) / tangent[0]],
    [...up.map((value) => value / tangent[1]), -dot(up, eye) / tangent[1]],
    [...forward.map((value) => (value * (FAR + NEAR)) / (FAR - NEAR)), (-dot(forward, eye) * (FAR + NEAR) - 2 * FAR * NEAR) / (FAR - NEAR)],
    [...forward, -dot(forward, eye)],
  ]
  return [0, 1, 2, 3].flatMap((column) => rows.map((row) => row[column] ?? 0))
}
