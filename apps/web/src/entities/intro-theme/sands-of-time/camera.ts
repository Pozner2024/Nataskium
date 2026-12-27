// Камера интро: приближается к струе песка, проходит сквозь неё и медленно обходит сооружения
import { HOURGLASS_HALF_WIDTH, HOURGLASS_HEIGHT, NECK_Y } from './hourglass'
import { ORBIT, type Baked } from './bake'
import { DIVE, ERAS, morphAt, smooth, type Era } from './timing'

export type Camera = { eye: readonly [number, number, number]; target: readonly [number, number, number] }
export const HALF_FOV_TAN = Math.tan((16 * Math.PI) / 180)
const ERAS_END = 6.4
const EYE_LIFT = 0.085
// Запас вокруг фигуры: по высоте и по ширине кадра
const ROOM_Y = 1.36
const ROOM_X = 1.02
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function distanceFor(height: number, halfWidth: number, aspect: number): number {
  return Math.max((height / 2) * ROOM_Y, (halfWidth * ROOM_X) / aspect) / HALF_FOV_TAN
}

type Framing = { distance: number; middle: number }

function framing(era: Era, { grains }: Baked, aspect: number): Framing {
  if (era === 'hourglass') return { distance: distanceFor(HOURGLASS_HEIGHT, HOURGLASS_HALF_WIDTH, aspect), middle: HOURGLASS_HEIGHT / 2 }
  const { height, halfWidth, halfDepth } = grains[era]
  // Волна намеренно шире кадра
  if (era === 'wave') return { distance: distanceFor(height * 1.15, 0, aspect), middle: height * 0.5 }
  return { distance: distanceFor(height, halfWidth, aspect) + halfDepth * 0.6, middle: height * 0.45 }
}

// Пирамида и всё после неё стоят дальше часов: пройдя сквозь струю, камера оказывается перед ними
export function monumentsZ(baked: Baked, aspect: number): number {
  return -(framing('pyramid', baked, aspect).distance + 0.9)
}

export function cameraAt(seconds: number, baked: Baked, aspect: number): Camera {
  const { index, progress } = morphAt(seconds)
  const [from, to] = [framing(ERAS[Math.max(1, index)]!, baked, aspect), framing(ERAS[index + 1]!, baked, aspect)]
  const eased = smooth(0, 1, progress)
  const distance = mix(from.distance, to.distance, eased) * mix(1.02, 0.97, smooth(DIVE.to, ERAS_END, seconds))
  const middle = mix(from.middle, to.middle, eased)
  const z = monumentsZ(baked, aspect)
  const angle = ORBIT * smooth(DIVE.to - 0.2, ERAS_END, seconds)
  const orbit: Camera['eye'] = [Math.sin(angle) * distance, middle + distance * EYE_LIFT, z + Math.cos(angle) * distance]
  if (seconds >= DIVE.to) return { eye: orbit, target: [0, middle, z] }

  const start = framing('hourglass', baked, aspect)
  const dive = smooth(DIVE.from, DIVE.to, seconds)
  const drift = 1 - 0.04 * Math.min(1, seconds / DIVE.from)
  const eyeZ = mix(start.distance * drift, orbit[2], dive)
  // У самой горловины камера идёт точно вдоль струи
  const level = smooth(0.1, 0.55, dive)
  const rise = smooth(0.62, 1, dive)
  return {
    eye: [mix(0.32 * (1 - level), orbit[0], rise), mix(mix(start.middle + 0.3, NECK_Y - 0.1, level), orbit[1], rise), eyeZ],
    target: [0, mix(mix(start.middle, NECK_Y - 0.1, level), middle, rise), mix(-1, z, Math.max(rise, 0.2))],
  }
}
