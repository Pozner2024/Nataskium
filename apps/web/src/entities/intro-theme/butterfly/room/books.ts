import { motion } from '../motion'
import type { Vector } from '../math'
import { MATERIAL, type Mesh, tint } from './mesh'
import type { Models } from './models'
import { BRASS, IVORY } from './palette'

export type Book = (x: number, y: number, z: number, index: number, yaw: number, thickness?: number, scale?: number) => void

const { PI, sin, cos } = Math
const COVERS = [0x28394d, 0x65744a, 0x984f35, 0x72889a]
const GRID_SLOT = 6
const BOTANICAL_SLOT = 13

export function createBooks({ addVertex, addTriangle, triangle, quad, box }: Mesh, models: Models) {
  const book: Book = (x, y, z, index, yaw, thickness = 0.031, scale = 1) => {
    const base = COVERS[index]!
    const color = tint(base)
    const point = (a: number, b: number, c: number): Vector => [x + scale * (a * cos(yaw) - c * sin(yaw)), y + b, z + scale * (c * cos(yaw) + a * sin(yaw))]
    for (const isTop of [false, true]) {
      const level = isTop ? thickness - 0.002 : 0.002
      const corners = (z < 0.4 && x < 0 ? models.cover : models.coverFar).map(([a, b, c]) => {
        const u = ((index % 3) + 0.5 + a / 0.225) / 3
        const v = (Math.floor(index / 3) + 0.5 - b / 0.289) / 2
        return addVertex(point(a, level + c * 0.8, b), color, u, v, isTop ? MATERIAL.cover : MATERIAL.cloth)
      })
      for (let i = 0; i < corners.length; i += 3) addTriangle(corners[i]!, corners[i + 1]!, corners[i + 2]!)
    }
    const h = (thickness - 0.008) / 3
    for (let i = 0; i < 3; i++) {
      box(x, y + 0.004 + h * (i + 0.5), z, (0.21 - (i === 1 ? 0.0019 : 0)) * scale, h, 0.27 * scale, i === 0 ? 0xe5cfad : 0xfaebd2, MATERIAL.pageEdge, yaw)
    }
    const edge = (a: number, b: number, bias = 0) => point(-0.104 - 0.009 * sin(a * PI) - bias, thickness * a, b)
    for (let i = 0; i < 8; i++) {
      const a = i / 8
      const b = (i + 1) / 8
      quad(edge(a, -0.138), edge(a, 0.138), edge(b, 0.138), edge(b, -0.138), base, MATERIAL.cloth)
      if (index !== 0 || x > 3) continue
      for (const line of [-0.114, -0.109, 0.112]) {
        quad(edge(a, line, 0.0003), edge(a, line + 0.0013, 0.0003), edge(b, line + 0.0013, 0.0003), edge(b, line, 0.0003), 0xb69b68, MATERIAL.brass)
      }
    }
    if (index > 1 || x > 3) return
    const length = 0.032 + 0.009 * sin(z * 8 + x)
    const tail = (d: number, u: number, height: number) => point(-0.052 + 0.24 * d + u, height, -0.135 - d - u * 0.36)
    const ribbon = index ? 0x9d432b : 0xca9349
    const drop = (d: number) => 0.0006 + thickness * 0.51 * (1 - motion.ramp(d, 0.004, length))
    for (let i = 0; i < 6; i++) {
      const a = (i * length) / 6
      const b = ((i + 1) * length) / 6
      quad(tail(a, 0, drop(a)), tail(a, 0.011, drop(a)), tail(b, 0.011, drop(b)), tail(b, 0, drop(b)), ribbon, MATERIAL.cloth)
    }
  }

  function pencil(x: number, z: number, yaw: number, paint: number) {
    const y = 0.7996
    const radius = 0.0052
    const rings = [[-0.091, 1], [0.058, 1], [0.064, 1], [0.068, 1], [0.085, 0.27], [0.091, 0]] as const
    const colors = [paint, BRASS, paint, 0xf3cb98, 0x363438]
    const point = (index: number, side: number): Vector => {
      const [length, size] = rings[index]!
      const angle = (side * PI) / 3
      const dx = radius * size * cos(angle)
      return [x + dx * cos(yaw) - length * sin(yaw), y + radius * size * sin(angle), z + dx * sin(yaw) + length * cos(yaw)]
    }
    for (let j = 0; j < 6; j++) {
      triangle([x + 0.091 * sin(yaw), y, z - 0.091 * cos(yaw)], point(0, j), point(0, j + 1), paint, MATERIAL.paint)
      colors.forEach((color, i) => {
        quad(point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), color, i === 1 ? MATERIAL.brass : MATERIAL.paint)
      })
    }
  }

  function sketchbook(x: number, z: number, yaw: number, slot: number) {
    const point = (a: number, b: number, c: number): Vector => [x + a * cos(yaw) - c * sin(yaw), 0.795 + b, z + c * cos(yaw) + a * sin(yaw)]
    box(x, 0.797, z, 0.414, 0.004, 0.266, 0x405344, MATERIAL.cloth, yaw)
    for (const s of [-1, 1]) {
      const edge = (u: number, v: number) => point(s * u * 0.201, 0.014 + 0.011 * sin(PI * u ** 0.49), v * 0.128)
      box(...point(0.1 * s, 0.008, 0), 0.198, 0.009, 0.252, 0xf5ebd7, MATERIAL.pageEdge, yaw)
      for (let i = 0; i < 14; i++) {
        const a = i / 14
        const b = (i + 1) / 14
        if (slot === BOTANICAL_SLOT && s > 0) {
          quad(edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1), IVORY, MATERIAL.botanicalPrint, 0.32 / 14, 0.48, 0.671 + 0.32 * a, 0.51)
        } else {
          const paper = slot === GRID_SLOT ? MATERIAL.gridPaper : MATERIAL.linedPaper
          quad(edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1), IVORY, paper, s / 14, 1, (s < 0 ? 1 : 0) + s * a, 0)
        }
        for (const end of [-1, 1]) {
          quad(point(s * a * 0.201, 0.004, 0.128 * end), point(s * b * 0.201, 0.004, 0.128 * end), edge(b, end), edge(a, end), 0xf2e5ce, MATERIAL.pageEdge)
        }
      }
    }
  }

  return { book, pencil, sketchbook }
}
