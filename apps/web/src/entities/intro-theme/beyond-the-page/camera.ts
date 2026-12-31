// Камера: проход мимо шкафа, взгляд на книгу, полёт через тоннель из строк
import type { Vector } from '../stage/mesh'
import layout from './layout.json'
import { motion, tallness } from './motion'
import { add, clamp, dot, fromAxes, lerp, mix, multiply, rotate, slerp, smooth, turnAbout, type Quaternion } from './vector'

export type Camera = { eye: Vector; right: Vector; up: Vector; forward: Vector; tanX: number; tanY: number }

// Кадры пути из Blender: место и поворот. Первые — проход, следующие — раскрытие, остальные — подъём строки
const path = layout.path as [number, number, number, ...Quaternion][]
const WALK_FRAMES = 36
const OPENING_FRAMES = 38
const RISE_SECONDS = 2.25
const FRONTAL = fromAxes([1, 0, 0], [0, 0, 1], [0, -1, 0])
const TUNNEL = { start: -8.7, end: 6.6, height: 2.9 }
export const tunnelHeight = TUNNEL.height

const tunnelProgress = (seconds: number) => clamp((seconds - motion.tunnel.from - 0.35) / motion.tunnel.fly)
// Где камера в тоннеле: разгон и мягкое торможение
export function tunnelDepth(seconds: number) {
  const f = tunnelProgress(seconds)
  return mix(TUNNEL.start, TUNNEL.end, smooth(0, 1, f) * 0.6 + 0.4 * (1 - (1 - f) ** 2))
}

function pathFrame(seconds: number) {
  const { walk, lines: { from: [rise] } } = motion
  if (seconds < walk) return WALK_FRAMES * (seconds / walk) ** 1.18
  if (seconds < rise) return WALK_FRAMES + ((seconds - walk) / (rise - walk)) * OPENING_FRAMES
  const u = clamp((seconds - rise) / RISE_SECONDS)
  const opened = WALK_FRAMES + OPENING_FRAMES
  return opened + (path.length - opened - 1) * (1 - (1 - u) ** 1.6)
}

// Среднее по соседним кадрам убирает рывки на стыках частей пути
function followPath(seconds: number): { eye: Vector; turn: Quaternion } {
  const frame = pathFrame(seconds)
  let eye: Vector = [0, 0, 0]
  let turn: Quaternion | undefined
  let sum = 0
  for (let k = -6; k <= 6; k++) {
    const at = Math.min(path.length - 1.001, Math.max(0, frame + k * 0.9))
    const i = Math.floor(at)
    const [x0, y0, z0, ...turn0] = path[i]!
    const [x1, y1, z1, ...turn1] = path[i + 1]!
    const weight = Math.exp((-k * k) / 12)
    sum += weight
    eye = add(eye, lerp([x0, y0, z0], [x1, y1, z1], at - i), weight)
    const here = slerp(turn0, turn1, at - i)
    turn = turn ? slerp(turn, here, weight / sum) : here
  }
  return { eye: [eye[0] / sum, eye[1] / sum, eye[2] / sum], turn: turn ?? FRONTAL }
}

export function cameraAt(seconds: number, aspect: number): Camera {
  const tall = tallness(aspect)
  const opening = seconds - motion.walk
  let { eye, turn } = followPath(seconds)
  // На узком экране книга стоит посередине, а раскрытая — помещается целиком
  let tanX = mix(Math.max(0.3, 0.16 * aspect), mix(0.27, 0.43, smooth(-0.2, 1, opening)), tall)
  const toBook = add([0.6 * (1 - smooth(0.4, 1.3, opening)), 0, 0.3], eye, -1)
  const aside = Math.atan(dot(toBook, rotate(turn, [1, 0, 0])) / dot(toBook, rotate(turn, [0, 0, -1])))
  turn = multiply(turnAbout(rotate(turn, [0, 1, 0]), -aside * tall), turn)
  const inside = smooth(0, motion.tunnel.turn, seconds - motion.tunnel.from)
  if (inside > 0) {
    const sway = Math.sin(Math.PI * tunnelProgress(seconds)) * 0.1
    eye = lerp(eye, [0, tunnelDepth(seconds), TUNNEL.height], inside)
    turn = slerp(turn, multiply(turnAbout([0, 1, 0], sway), FRONTAL), inside)
    tanX = mix(tanX, mix(0.4, 0.43, tall), inside)
  }
  return { eye, right: rotate(turn, [1, 0, 0]), up: rotate(turn, [0, 1, 0]), forward: rotate(turn, [0, 0, -1]), tanX, tanY: tanX / aspect }
}
