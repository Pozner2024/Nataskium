// Общие приёмы для растений: случайные размеры, ветки, листья. Ряд чисел один на все растения
import { createRandom, TAU, type Vector } from '../math'
import { MATERIAL, type Mesh } from './mesh'

const { PI, abs, cos, sin } = Math
const LEAF_STEPS = 6

export const add = ([x, y, z]: Vector, [dx, dy, dz]: Vector, k = 1): Vector => [x + dx * k, y + dy * k, z + dz * k]
export const polar = (angle: number, rise = 0): Vector => [cos(angle), rise, sin(angle)]
export const unit = ([x, y, z]: Vector): Vector => {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}
export const cross = ([x, y, z]: Vector, [a, b, c]: Vector): Vector => [y * c - z * b, z * a - x * c, x * b - y * a]
// Точка между a и b
export const along = (a: Vector, b: Vector, k: number) => add(a, add(b, a, -1), k)

export function createPlants(mesh: Mesh) {
  const { quad, triangle } = mesh
  const random = createRandom(381847)
  const between = (a: number, b: number) => a + (b - a) * random()
  const pick = (palette: readonly number[]) => palette[Math.floor(random() * palette.length)]!

  function branch(a: Vector, b: Vector, r0: number, r1: number, color: number, sides = 6) {
    const axis = unit(add(b, a, -1))
    const u = unit(cross(axis, abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const v = cross(u, axis)
    const circle = (p: Vector, r: number, i: number) => add(add(p, u, r * cos((i * TAU) / sides)), v, r * sin((i * TAU) / sides))
    for (let i = 0; i < sides; i++) {
      quad(circle(a, r0, i), circle(a, r0, i + 1), circle(b, r1, i + 1), circle(b, r1, i), color, MATERIAL.bark, 1 / sides, 1, i / sides, 0)
    }
  }

  function blade(root: Vector, angle: number, rise: number, length: number, width: number, color: number) {
    const axis = unit(polar(angle, rise))
    const transverse = unit(polar(angle + PI / 2, between(-0.76, 0.76)))
    const tip = add(root, axis, length)
    tip[1] -= width * between(0.1, 0.65)
    const a = add(root, axis, length * 0.33)
    const b = add(root, axis, length * 0.71)
    a[1] += width * 0.36
    b[1] += width * 0.27
    for (const s of [-1, 1]) {
      const left = add(a, transverse, s * width)
      const right = add(b, transverse, s * width * 0.73)
      left[1] -= width * 0.27
      right[1] -= width * 0.31
      triangle(root, left, a, color, MATERIAL.leaf)
      quad(a, left, right, b, color, MATERIAL.leaf)
      triangle(tip, right, b, color, MATERIAL.leaf)
    }
  }

  // Широкий лист с прожилками: point задаёт его форму по длине и стороне
  function veinedLeaf(point: (i: number, side: number) => Vector, color: number, material: number) {
    for (let i = 0; i < LEAF_STEPS; i++) {
      for (const s of [-1, 1]) {
        quad(point(i, 0), point(i, s), point(i + 1, s), point(i + 1, 0), color, material, s * 0.5, 1 / LEAF_STEPS, 0.5, i / LEAF_STEPS)
      }
    }
  }

  return { ...mesh, random, between, pick, branch, blade, veinedLeaf }
}

export type Plants = ReturnType<typeof createPlants>
export { LEAF_STEPS }
