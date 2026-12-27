// Режиссура интро: четыре спокойные композиции и один непрерывный ход камеры между ними
import { NATURE_OF_LIGHT_SECONDS, smooth } from './timing'
import { BALL, MILESTONES, MIRROR, OUTPUT, SCREEN_CENTER } from './optics'

export type Vec3 = [number, number, number]
export type Frame = { position: Vec3; target: Vec3; lens: number; aperture: number; front: number; glow: number; settle: number }

export { NATURE_OF_LIGHT_SECONDS } from './timing'
export const BEAM_HEIGHT = 0.8
const LENS_TANGENT = 0.3
const MIN_RATIO = 1.2
const EXIT = (-Math.atan2(OUTPUT.direction[0], -OUTPUT.direction[1]) * 180) / Math.PI

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

// Время, цель x y z, поворот°, высота°, половина ширины кадра, размытие
type Key = [number, number, number, number, number, number, number, number]
const [mx, mz] = MIRROR.center
const [bx, bz] = BALL.center
const [sx, sz] = SCREEN_CENTER
// Камера проходит точки без остановок: в каждой скорость меняется плавно, но до нуля не падает
const KEYS: Key[] = [
  // Зеркало; призма ждёт справа в расфокусе
  [-0.6, mx + 0.4, 0.72, mz + 0.6, -26, 17, 2.6, 1],
  [0.85, mx + 1.1, 0.72, mz + 1.25, -23, 15, 2.32, 1.15],
  // Призма: свет входит и выходит уже цветным
  [2, -4.5, 0.72, -0.48, -10, 28, 2.42, 0.62],
  // Весь веер от призмы до линзы, взгляд сверху раскрывает его ширину: кульминация
  [3.25, -2.1, 0.65, -0.25, 10, 45, 3.35, 0.36],
  // Линза и вторая призма: веер сходится
  [4.7, 2.4, 0.65, -0.35, 6, 33, 3.5, 0.48],
  // Шарик: луч расширяется. Камера справа, вторая призма его не закрывает
  [6, bx + 0.45, 0.75, bz - 0.65, 14, 18, 2.25, 0.68],
  [7.15, sx, 0.84, sz, EXIT, 0, 1.05, 0],
  [12, sx, 0.84, sz, EXIT, 0, 1.03, 0],
]
// Узкий экран телефона: камера ближе к ходу луча и смотрит вдоль него, приборы встают один над другим и помещаются целиком
const PHONE_KEYS: Key[] = [
  [-0.6, mx - 0.1, 0.72, mz + 0.1, -34, 22, 1.6, 1],
  [0.75, mx + 0.1, 0.72, mz + 0.35, -36, 21, 1.53, 1.1],
  [1.75, -4.7, 0.72, -0.4, -44, 31, 1.75, 0.62],
  [3.4, -0.7, 0.68, 0, -60, 40, 1.75, 0.36],
  [5.1, 4.9, 0.68, -0.4, -48, 31, 1.75, 0.48],
  [6, bx + 0.1, 0.75, bz - 0.3, -12, 21, 1.35, 0.5],
  [7.15, sx, 0.84, sz, EXIT, 0, 0.42, 0],
  [12, sx, 0.84, sz, EXIT, 0, 0.41, 0],
]
const PHONE_RATIO = 0.6

// Видимая скорость луча почти постоянна: там, где он идёт к зрителю и перспектива его укорачивает, он быстрее.
// Смена скорости плавная, остановок у приборов нет; в начале мягкий разгон
const FRONT_START = 6.75
const FRONT_SPEED = 3.1
const TOWARDS_VIEWER = 1.62
const STEP = 0.05

function speedAt(distance: number): number {
  const { mirror, prismIn, secondOut } = MILESTONES
  const towards = smooth(mirror - 0.5, mirror + 0.5, distance) * (1 - smooth(prismIn - 0.7, prismIn + 0.5, distance)) + smooth(secondOut - 0.6, secondOut + 0.5, distance)
  return FRONT_SPEED * (1 + (TOWARDS_VIEWER - 1) * towards) * (0.55 + 0.45 * smooth(FRONT_START, FRONT_START + 0.7, distance))
}

// Когда луч проходит каждые STEP пути
const passed = (() => {
  const times = [0]
  for (let distance = FRONT_START; distance < MILESTONES.screen; distance += STEP) times.push(times[times.length - 1]! + STEP / speedAt(distance + STEP / 2))
  return times
})()

function frontAt(time: number): number {
  let i = 0
  while (i < passed.length - 2 && time > passed[i + 1]!) i++
  return FRONT_START + STEP * (i + (time - passed[i]!) / (passed[i + 1]! - passed[i]!))
}

function timeOf(distance: number): number {
  const place = (distance - FRONT_START) / STEP
  const i = Math.min(passed.length - 2, Math.floor(place))
  return Number((passed[i]! + (passed[i + 1]! - passed[i]!) * (place - i)).toFixed(3))
}

// Когда луч приходит к каждому прибору: по этим же секундам идёт звук
export const EVENTS = {
  beam: 0.1,
  mirror: timeOf(MILESTONES.mirror), prismIn: timeOf(MILESTONES.prismIn), prismOut: timeOf(MILESTONES.prismOut),
  lensIn: timeOf(MILESTONES.lensIn), lensOut: timeOf(MILESTONES.lensOut),
  secondIn: timeOf(MILESTONES.secondIn), secondOut: timeOf(MILESTONES.secondOut),
  ball: timeOf(MILESTONES.ball), glow: 6, white: 7.4,
}
// Кадр сцены переходит в лёгкий фон игры с радугой; после этого сцена больше не считается
const SETTLE = [NATURE_OF_LIGHT_SECONDS - 0.7, NATURE_OF_LIGHT_SECONDS] as const

function keyed(keys: Key[], column: number, time: number): number {
  let i = 0
  while (i < keys.length - 2 && time > keys[i + 1]![0]) i++
  const [a, b] = [keys[i]!, keys[i + 1]!]
  return a[column]! + (b[column]! - a[column]!) * clamp01((time - a[0]) / (b[0] - a[0]))
}

// Ход по точкам, усреднённый по времени гауссом: остановки мягкие, рывков нет по построению
const SOFTNESS = 0.34
const TAPS = Array.from({ length: 25 }, (_, i) => (i - 12) / 4)
const WEIGHTS = TAPS.map((x) => Math.exp((-x * x) / 2))
const TOTAL = WEIGHTS.reduce((a, b) => a + b)
const track = (keys: Key[], column: number, time: number) => TAPS.reduce((sum, x, i) => sum + WEIGHTS[i]! * keyed(keys, column, time + x * SOFTNESS), 0) / TOTAL

export function createMotion(ratio: number) {
  // От телефона до 6:5 кадры плавно переходят друг в друга, шире — только основные
  const wide = smooth(PHONE_RATIO, MIN_RATIO, ratio)
  const blend = (column: number, time: number, phoneScale = 1, wideScale = 1) => (
    (wide < 1 ? (1 - wide) * phoneScale * track(PHONE_KEYS, column, time) : 0) + (wide > 0 ? wide * wideScale * track(KEYS, column, time) : 0)
  )
  return (time: number): Frame => {
    const target: Vec3 = [blend(1, time), blend(2, time), blend(3, time)]
    const turn = (blend(4, time) * Math.PI) / 180
    const tilt = (blend(5, time) * Math.PI) / 180
    const away = blend(6, time, 1 / (LENS_TANGENT * ratio), 1 / (LENS_TANGENT * Math.max(ratio, MIN_RATIO)))
    return {
      target,
      position: [
        target[0] + away * Math.sin(turn) * Math.cos(tilt),
        target[1] + away * Math.sin(tilt),
        target[2] + away * Math.cos(turn) * Math.cos(tilt),
      ],
      lens: LENS_TANGENT,
      aperture: Math.max(0, blend(7, time)),
      front: frontAt(time),
      settle: smooth(SETTLE[0], SETTLE[1], time),
      glow: smooth(EVENTS.glow, EVENTS.white, time) ** 1.4,
    }
  }
}
