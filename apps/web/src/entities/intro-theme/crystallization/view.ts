// Проекция камеры и место предмета на экране
import type { Camera } from './camera'
import type { Vec } from './crystals'

export const NEAR = 0.05
export const FAR = 120
// Прямоугольник в пикселях: левый нижний и правый верхний углы
export type Box = [number, number, number, number]
export type View = { matrix: Float32Array; eye: Vec; scale: [number, number] }

export function basis({ eye, target }: Camera) {
  const d = target.map((value, k) => value - eye[k]!) as Vec
  const size = Math.hypot(...d)
  const f: Vec = [d[0] / size, d[1] / size, d[2] / size]
  const flat = Math.hypot(f[0], f[1])
  const r: Vec = [f[1] / flat, -f[0] / flat, 0]
  const u: Vec = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  return { f, r, u }
}

// level — вид из-под зеркала раствора: z → 2·уровень − z
export function viewOf(camera: Camera, aspect: number, level?: number): View {
  const { f, r, u } = basis(camera)
  const { eye, tan } = camera
  const scale: [number, number] = [1 / (tan * aspect), 1 / tan]
  const [a, b] = [(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)]
  const dot = (v: Vec) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]
  const column = (k: 0 | 1 | 2) => [scale[0] * r[k], scale[1] * u[k], a * f[k], f[k]]
  const m = [...column(0), ...column(1), ...column(2), -scale[0] * dot(r), -scale[1] * dot(u), -a * dot(f) + b, -dot(f)]
  if (level === undefined) return { matrix: new Float32Array(m), eye, scale }
  for (let k = 0; k < 4; k++) {
    m[12 + k]! += 2 * level * m[8 + k]!
    m[8 + k]! *= -1
  }
  return { matrix: new Float32Array(m), eye: [eye[0], eye[1], 2 * level - eye[2]], scale }
}

// Где на экране шар; null — его не видно
export function boxOf({ matrix: m, scale }: View, [x, y, z]: Vec, radius: number, width: number, height: number): Box | null {
  const at = (k: number) => m[k]! * x + m[4 + k]! * y + m[8 + k]! * z + m[12 + k]!
  const depth = at(3)
  if (depth < -radius) return null
  if (depth < radius + NEAR) return [0, 0, width, height]
  const edge = (k: 0 | 1, side: number, size: number) => ((at(k) / depth + (side * radius * scale[k] * 1.1) / (depth - radius)) * 0.5 + 0.5) * size + side * 2
  const box: Box = [Math.max(0, Math.floor(edge(0, -1, width))), Math.max(0, Math.floor(edge(1, -1, height))), Math.min(width, Math.ceil(edge(0, 1, width))), Math.min(height, Math.ceil(edge(1, 1, height)))]
  return box[0] < box[2] && box[1] < box[3] ? box : null
}

export function joined(a: Box | null, b: Box | null): Box | null {
  if (!a || !b) return a ?? b
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
}

const LANDSCAPE = { aspect: 16 / 9, height: 0.45 }
const PORTRAIT = { aspect: 9 / 16, height: 0.45 }
const PLATE_ASPECT = 4 / 3

// Какая часть снимка лаборатории остаётся фоном задания: та же, что у game-bg.webp при background-size: cover.
// Третье и четвёртое числа — доля картинки, попавшая в кадр
export function gameWindow(aspect: number): [number, number, number, number] {
  const image = aspect <= 1 ? PORTRAIT : LANDSCAPE
  const [x, y] = aspect >= image.aspect ? [1, image.aspect / aspect] : [aspect / image.aspect, 1]
  return [(x * image.height * image.aspect) / PLATE_ASPECT / 2, (y * image.height) / 2, x, y]
}
