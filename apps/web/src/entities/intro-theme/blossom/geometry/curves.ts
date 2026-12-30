// Векторы, кривые и трубки для веток, оправы и ручек
import type { MeshBuilder } from './mesh'
import type { Vector } from '../../stage/mesh'

const { PI, sin, cos, hypot, min, max, floor, abs, ceil } = Math
const TAU = 2 * PI
const TANGENT_STEP = 0.001
const UP: Vector = [0, 1, 0]

export const add = (a: Vector, b: Vector, scale = 1): Vector => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale]
const multiply = (a: Vector, scale: number): Vector => [a[0] * scale, a[1] * scale, a[2] * scale]
export const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// Поворот от x к y
export const turn = (x: Vector, y: Vector, angle: number): Vector => add(multiply(x, cos(angle)), y, sin(angle))

export function unit(a: Vector): Vector {
  const length = hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

// Две оси поперёк нормали
export function basis(normal: Vector): [Vector, Vector] {
  const right = unit(cross(abs(normal[1]) > 0.96 ? [1, 0, 0] : UP, normal))
  return [right, cross(normal, right)]
}

// Плавная кривая через все узлы
export function spline(knots: Vector[]): (t: number) => Vector {
  const last = knots.length - 1
  return (t) => {
    const position = min(0.9999999, max(0, t)) * last
    const i = floor(position)
    const s = position - i
    const [a, b, c, d] = [knots[max(i - 1, 0)]!, knots[i]!, knots[i + 1]!, knots[min(last, i + 2)]!]
    const along = (k: 0 | 1 | 2) => {
      const m = (c[k] - a[k]) * 0.5
      const n = (d[k] - b[k]) * 0.5
      return b[k] + s * (m + s * (3 * (c[k] - b[k]) - 2 * m - n + s * (2 * (b[k] - c[k]) + m + n)))
    }
    return [along(0), along(1), along(2)]
  }
}

type Tube = { rgb: number; material: number; steps?: number; sides?: number }
type Oval = { width: number; height: number; rgb: number; material: number; steps?: number }

export function createCurves(grid: MeshBuilder['grid']) {
  // Сечение поворачивается вместе с кривой, поэтому изогнутая ветка не сплющивается
  function tube(path: (t: number) => Vector, radius: (t: number) => number, { rgb, material, steps = 12, sides = 6 }: Tube) {
    let x: Vector | undefined
    let y: Vector = UP
    let center: Vector = UP
    grid(sides, steps, rgb, material, (u, t, i) => {
      if (i === 0) {
        center = path(t)
        const axis = unit(add(path(min(t + TANGENT_STEP, 1)), path(max(t - TANGENT_STEP, 0)), -1))
        if (x) {
          y = unit(cross(axis, x))
          x = cross(y, axis)
        } else [x, y] = basis(axis)
      }
      const normal = turn(x!, y, TAU * u)
      return [add(center, normal, radius(t)), normal, u, t]
    })
  }

  function oval(center: Vector, axis: Vector, { width, height, rgb, material, steps = 6 }: Oval) {
    const [x, y] = basis(axis)
    grid(steps, ceil(steps * 0.67), rgb, material, (u, v) => {
      const angle = PI * (v - 0.5)
      const radial = turn(x, y, u * TAU)
      return [
        add(add(center, radial, width * cos(angle)), axis, height * sin(angle)),
        unit(add(multiply(radial, cos(angle) / width), axis, sin(angle) / height)),
      ]
    })
  }

  return { tube, oval }
}

export type Curves = ReturnType<typeof createCurves>
