// Путь бабочки и камеры. sourceTime — время сцены, playbackTime — время показа: рисунок и полёт по классу ускорены
import { clamp, mix, type Vector } from './math'

export type Pose = {
  eye: Vector
  forward: Vector
  right: Vector
  up: Vector
  lens: number
  bug: Vector
  amplitude: number
  beat: number
  air: number
  bank: number
  aim: Vector
  across: Vector
  normal: Vector
  print: number
}

const { cos, sin, PI } = Math

const sourceDuration = 18.32
const duration = 15.95
const spread = { x: -2.135, z: 2.96, leaf: 0.25, depth: 0.285, top: 0.825 }
// Место шестой бабочки: правая страница, правый нижний угол
const landingX = spread.leaf * 0.75
const landingZ = spread.depth * (0.5 - 0.81)
const landing: Vector = [spread.x + landingX, spread.top + 0.00132, spread.z + landingZ]
const contact = 0.28
const closure = 1.58
const pencilExit = 2.26
const unfold = 2.48
const flight = 3.85
const playbackFlight = 3.1
const lilacTime = 7.25
const lilacSource = 9.62
const step = 0.74
// Размах крыльев 9 см, размеры сцены в метрах
const halfSpan = 0.045
const startX = -1.05
const pageY = 0.819
const origin: Vector = [startX, pageY + 0.0013, 0]

function ramp(t: number, from: number, to: number): number {
  const x = clamp((t - from) / (to - from))
  return x * x * x * (10 + x * (6 * x - 15))
}

// Кривая Эрмита между вылетом и сиренью: скорость показа меняется без рывка
function sourceTime(playbackTime: number): number {
  const t = Math.max(0, Math.min(duration, playbackTime))
  if (t <= playbackFlight) return (t * flight) / playbackFlight
  if (t >= lilacTime) return t + lilacSource - lilacTime
  const span = lilacTime - playbackFlight
  const u = (t - playbackFlight) / span
  const u2 = u * u
  const u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * flight + ((u3 - 2 * u2 + u) * span * flight) / playbackFlight
    + (-2 * u3 + 3 * u2) * lilacSource + (u3 - u2) * span
}

// Кубический B-сплайн: скорость и ускорение на стыках совпадают
function sample<T extends readonly number[]>(knots: readonly T[], k: number): T {
  const i = Math.floor(k)
  const t = k - i
  const r = 1 - t
  const last = knots[knots.length - 1]!
  const a = knots[Math.max(0, i - 1)] ?? last
  const b = knots[i] ?? last
  const c = knots[i + 1] ?? last
  const d = knots[i + 2] ?? last
  return b.map((v, j) => (r * r * r * a[j]! + (4 - 6 * t * t + 3 * t * t * t) * v
    + (1 + 3 * t + 3 * t * t - 3 * t * t * t) * c[j]! + t * t * t * d[j]!) / 6) as unknown as T
}

// Окно открыто в точке x = -3.6, z = 5
const path: Vector[] = [
  origin, origin, [-1.025, 1.10, 0.15],
  [-0.78, 1.44, 0.68],
  [-0.4, 1.50, 1.58],
  [0.02, 1.40, 3.05],
  [0.19, 1.70, 5.12],
  [-0.39, 1.57, 6.36],
  [-1.15, 1.40, 6.46],
  [-2.04, 1.75, 5.74],
  [-2.92, 1.97, 5.15],
  [-3.92, 2.03, 4.995],
  [-5.08, 2.22, 4.80],
  [-5.08, 2.12, 2.68],
  [-3.85, 1.91, 2.48],
  [-2.94, 1.63, 2.55],
  [-2.34, 1.205, 2.798],
  [landing[0] - 0.012, 0.847, landing[2] - 0.025], landing, landing, landing, landing,
]

// Поворот, наклон вниз, расстояние, сдвиг кадра вбок и вверх
const camera: [number, number, number, number, number][] = [
  [0, 90, 0.63, 0, 0],
  [0, 87, 0.65, 0, 0],
  [3, 65, 0.72, 0.028, 0.03],
  [11, 33, 0.81, 0.047, 0.052],
  [16, 13, 0.95, 0.018, 0.062],
  [10, 9, 1.02, -0.05, 0.055],
  [-8, 10, 1.05, -0.045, 0.066],
  [-50, 8, 1.13, -0.09, 0.075],
  [-86, 7, 1.13, -0.068, 0.074],
  [-106, 8, 1.06, 0.026, 0.057],
  [-106, 9, 1, 0.038, 0.045],
  [-97, 8, 1.05, 0.008, 0.035],
  [-129, 5, 1.03, -0.047, 0.058],
  [-213, 8, 1.10, -0.058, 0.06],
  [-258, 9, 1.13, -0.028, 0.051],
  [-275, 16, 1.064, 0.027, 0.039],
  [-300, 38, 0.865, 0.029, 0.028],
  [-335, 64, 0.61, -0.028, 0.024],
  [-355, 82, 0.48, -0.081, 0.008],
  [-360, 88, 0.442, -0.125, 0.002],
  [-360, 89, 0.442, -0.125, 0.002],
  [-360, 89, 0.442, -0.125, 0.002],
]

function pose(t: number, width: number, height: number, playbackTime = t): Pose {
  const physicalSeconds = Math.max(0, playbackTime - playbackFlight)
  const seconds = Math.max(0, t - flight)
  const k = seconds / step
  const settle = ramp(k, 15.8, 17.72)
  const air = ramp(seconds, 0.4, 2.65) * (1 - settle)
  const print = ramp(k, 17.96, 19.03)
  const lens = mix(Math.max(1.48, (1.22 * width) / height), width < height ? 1.24 : 1.88, ramp(seconds, 0, 3.55))
  const initial = halfSpan * Math.max(((740 / 600) * lens * height) / width, (490 / 600) * lens)
  const center = sample(path, k)
  const [pan, tilt, range, left, high] = sample(camera, k)
  const yaw = (pan * PI) / 180
  const pitch = ((90 + (tilt - 90) * ramp(seconds, 0, 1.1)) * PI) / 180
  const portrait = 1 - ramp(width / height, 0.5, 1.26)
  const cameraScale = mix(0.48, 0.65, ramp(k, 15.1, 18.5))
  const distance = mix(initial, range * cameraScale, ramp(seconds, 0, 2.35))
    + portrait * ramp(k, 16.2, 18.5) * Math.max(0, (0.137 * lens * height) / width - 0.442 * cameraScale)
  const right: Vector = [cos(yaw), 0, -sin(yaw)]
  const forward: Vector = [sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)]
  const up: Vector = [sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch)]
  const crop = mix(Math.min(1, width / height), 1 - portrait, ramp(k, 16.56, 18.5))
  const eye = center.map((v, j) => v - distance * forward[j]! + left * crop * right[j]! + high * up[j]!) as Vector
  // Весь разворот остаётся в кадре, хотя бабочка садится не в середине
  const bookFraming = ramp(k, 16.56, 18.5)
  eye[0] -= (landingX - spread.leaf * 0.5) * bookFraming
  eye[2] -= landingZ * bookFraming
  const before = sample(path, Math.max(0, k - 0.32))
  const after = sample(path, k + 0.32)
  const dx = after[0] - before[0]
  const dz = after[2] - before[2]
  const course = mix(Math.atan2(dx, dz) * ramp(seconds, 0.4, 2.65), 0, ramp(k, 15.35, 17.38))
  const attack = air * (0.22 + Math.atan2(after[1] - before[1], Math.hypot(dx, dz)) * 0.36)
  const across: Vector = [cos(course), 0, -sin(course)]
  const aim: Vector = [sin(course) * cos(attack), sin(attack), cos(course) * cos(attack)]
  const normal: Vector = [-sin(course) * sin(attack), cos(attack), -cos(course) * sin(attack)]
  // Взмахи замедляются к посадке и заканчиваются раскрытыми крыльями
  const brake = clamp((k - 16.42) / 0.92)
  const wingsTime = Math.min(physicalSeconds, 16.42 * step - 1.62) + step * 0.92 * (brake - brake * brake * 0.5)
  const beat = wingsTime * 23.5 + 0.72 * sin(wingsTime * 2.1) - 1.2
  const glide = 0.36 + 0.64 * ramp(sin(wingsTime * 3.05 + 0.6), -0.72, 0.62)
  const amplitude = ramp(seconds, 0.08, 0.92) * (1 - ramp(k, 17.33, 18.42)) * mix(1, glide, air)
  const bank = air * (0.12 * sin(1.7 * physicalSeconds) + 0.13 * sin(course - yaw))
  const bug: Vector = [...center]
  bug[1] += air * (0.003 * sin(beat - 0.8) + 0.022 * sin(2.8 * physicalSeconds))
  bug[0] += air * 0.028 * across[0] * sin(physicalSeconds * 1.8)
  bug[2] += air * 0.028 * across[2] * sin(physicalSeconds * 1.8)
  return { eye, forward, right, up, lens, bug, amplitude, beat, air, bank, aim, across, normal, print }
}

export const motion = {
  duration,
  sourceDuration,
  sourceTime,
  contact,
  closure,
  pencilExit,
  unfold,
  flight,
  playbackFlight,
  halfSpan,
  startX,
  pageY,
  ramp,
  pose,
  spread,
}

// К концу камера встаёт над серединой разворота: по краям широкого экрана видны все бабочки
export function activityCamera(t: number, width: number, height: number, playbackTime: number): Pose {
  const shot = pose(t, width, height, playbackTime)
  if (width < height) return shot
  const settle = ramp(t, sourceDuration - 2.15, sourceDuration - 0.22)
  shot.lens += (Math.min(shot.lens, (1.21 * width) / height) - shot.lens) * settle
  shot.eye[0] += (spread.x - shot.eye[0]) * settle
  return shot
}
