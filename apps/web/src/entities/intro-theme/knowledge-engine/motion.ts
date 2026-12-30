export const DURATION = 8
export const TAU = 2 * Math.PI
export const MODULE = 0.09
export const GLASS_Z = 4.65
export const BALANCE = { x: 5.53, y: 1.91, radius: 2.58, hz: 2.5 }
export const IRIS = { x: 2.24, y: 5.36, radius: 1.98, z: 0.08 }
const TRAIN_Z = 0.05
const LOWER_Z = -0.85
const ESCAPE_TEETH = 20
const MINUTE = 60

export type Wheel = {
  x: number
  y: number
  z: number
  teeth: number
  spokes: number
  gold: boolean
  phase: number
  rate: number
  driver?: Wheel
}

export function pitch(teeth: number) {
  return MODULE * teeth / 2
}

// За полный цикл баланса анкер выпускает один зуб ходового колеса.
const center: Wheel = { x: 0, y: 0, z: TRAIN_Z, teeth: 60, spokes: 5, gold: true, phase: 0, rate: -BALANCE.hz / 60 }

// На линии центров суммарная фаза двух венцов всегда равна половине шага.
function mesh(driver: Wheel, teeth: number, bearing: number, gold: boolean, spokes = 5): Wheel {
  const offset = pitch(driver.teeth + teeth)
  const phase = bearing + Math.PI + ((bearing - driver.phase) * driver.teeth - Math.PI) / teeth
  return {
    x: driver.x + offset * Math.cos(bearing),
    y: driver.y + offset * Math.sin(bearing),
    z: driver.z,
    teeth, spokes, gold,
    phase: phase % TAU,
    rate: -driver.rate * driver.teeth / teeth,
    driver,
  }
}

const pinion = mesh(center, 24, -0.62, false, 4)
const third = mesh(pinion, 50, -0.36, true, 6)
const escape = mesh(third, ESCAPE_TEETH, 0.72, false)
const idler = mesh(center, 28, 2.67, false)
const barrel = mesh(idler, 66, 1.57, true, 6)
const west = mesh(idler, 32, -2.96, true)
const ratchet = mesh(west, 52, -1.53, false, 6)
const south = mesh(center, 22, -1.85, false, 4)
const springBarrel = mesh(south, 56, -1.24, true, 6)
const lowerPinion: Wheel = { ...center, z: LOWER_Z, gold: false, teeth: 24 }
const lower = mesh(lowerPinion, 56, -2.33, true)
const counter = mesh(lowerPinion, 46, 1.64, false)
const winding = mesh(lowerPinion, 48, -0.46, true)
const reduction = mesh(winding, 30, -1.68, false)
export const wheels = [center, pinion, third, escape, idler, barrel, west, ratchet, south, springBarrel, lowerPinion, lower, counter, winding, reduction]
export const parts = {
  fixed: 0, hour: 1, minute: 2, second: 3, balance: 4, spring: 5, fork: 6,
  iris: 7, collar: 8, blades: 9, firstWheel: 10,
} as const
export const PART_COUNT = parts.firstWheel + wheels.length
export const FORK = { x: 7.64, y: -0.28 }

export function smooth(from: number, to: number, t: number) {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

// Лёгкая неравномерность спуска сохраняет передаточные отношения во всех парах.
export function trainTime(seconds: number) {
  const beat = TAU * BALANCE.hz * 2
  return seconds + 0.42 * Math.sin(seconds * beat) / beat
}

export function wheelAngle(wheel: Wheel, time: number) {
  return wheel.phase + TAU * wheel.rate * time
}

export function balanceAngle(seconds: number) {
  return 1.52 * Math.sin(TAU * BALANCE.hz * seconds)
}

export function aperture(seconds: number) {
  return 0.12 * smooth(6.65, 7.31, seconds) + 1.23 * smooth(7.23, 7.98, seconds)
}

// Одна палитра преобразований на оба прохода, без перестройки сеток.
export function writePose(out: Float32Array, seconds: number) {
  function turn(part: number, x: number, y: number, angle: number) {
    const i = part * 4
    out[i] = x
    out[i + 1] = y
    out[i + 2] = Math.cos(angle)
    out[i + 3] = Math.sin(angle)
  }

  const time = trainTime(seconds)
  const dial = Math.PI / 2
  const minutes = 9 + (37 + time) / MINUTE
  turn(parts.fixed, 0, 0, 0)
  turn(parts.hour, 0, 0, dial - TAU * (10 + minutes / MINUTE) / 12)
  turn(parts.minute, 0, 0, dial - TAU * minutes / MINUTE)
  turn(parts.second, 0, 0, dial - TAU * (37 + time) / MINUTE)
  turn(parts.balance, BALANCE.x, BALANCE.y, balanceAngle(seconds))
  turn(parts.spring, BALANCE.x, BALANCE.y, 0)
  turn(parts.fork, FORK.x, FORK.y, 0.09 * Math.tanh(5 * Math.sin(TAU * BALANCE.hz * seconds)))
  turn(parts.iris, IRIS.x, IRIS.y, -0.87 * smooth(6, 7.72, seconds))
  turn(parts.collar, IRIS.x, IRIS.y, 1.32 * smooth(6.14, 7.84, seconds))
  turn(parts.blades, IRIS.x, IRIS.y, -0.25 * smooth(6.4, DURATION, seconds))
  wheels.forEach((wheel, index) => turn(parts.firstWheel + index, wheel.x, wheel.y, wheelAngle(wheel, time)))
}
