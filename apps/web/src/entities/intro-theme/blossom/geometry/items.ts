// Терраса и предметы на столе: ваза, книга, блокнот, ручка, чашка и очки
import type { Vector } from '../../stage/mesh'
import { motion } from '../motion'
import { spline, type Curves } from './curves'
import { MATERIAL, type MeshBuilder } from './mesh'

const { PI, sin, cos, abs, max } = Math
const TAU = 2 * PI
const CREAM = 0xfff9f0
const GOLD = 0xe9bc85
const TORTOISE = 0x481e19
const SIDES = [-1, 1] as const

export function buildParapet({ slab }: MeshBuilder) {
  slab([457.5, -40, 0], { size: [1200, 70, 44], radius: 0.9, bevel: 0.8, rgb: 0xfff7f0, material: MATERIAL.stone })
}

export function buildTerrace({ slab }: MeshBuilder) {
  slab([84, 34, 0], { size: [44, 220, 50], radius: 0.9, bevel: 0.72, rgb: 0xfff6ee, material: MATERIAL.stone })
  slab([457.5, -79, 100], { size: [1200, 8, 240], radius: 0.9, bevel: 0.73, rgb: 0xe9e0db, material: MATERIAL.stone })
}

export function buildTable({ revolve }: MeshBuilder) {
  revolve([
    [0, -75], [23, -75], [22.9, -74], [21, -73], [13, -71], [8, -66], [5.4, -59],
    [4.1, -48], [3.8, -24], [4.9, -16], [6.9, -10], [10, -6.3], [16, -3.2], [18, -2.35],
  ], 0xf6f1e9, MATERIAL.pedestal, 100)
  revolve([
    [0, -2.35], [43.1, -2.35], [44.32, -2.26], [44.75, -1.94], [44.98, -1.48],
    [45, -0.84], [44.86, -0.4], [44.52, -0.1], [44.02, 0], [43.77, 0], [0, 0],
  ], 0xfffcf8, MATERIAL.marble, 180)
}

export function buildVase({ revolve }: MeshBuilder) {
  revolve([
    [0, 0], [2.77, 0], [3.18, 0.16], [3.65, 1.22], [4.24, 3.8], [4.35, 5.2],
    [4.14, 7.3], [3.55, 9.2], [2.23, 11.6], [1.93, 12.52], [1.88, 12.99], [1.76, 13.06],
    [1.57, 12.95], [1.55, 12.55], [1.77, 11.6], [2.7, 8.6], [0, 8],
  ], 0xf6c8c0, MATERIAL.vase, 96)
}

type Binding = { size: Vector; cloth: number; ribbon: number }
export const BOOK: Binding = { size: [14.7, 1.96, 19.1], cloth: 0x966d50, ribbon: 0x75442d }
export const JOURNAL: Binding = { size: [17.4, 1.32, 12.35], cloth: 0x3c3536, ribbon: 0x8d2940 }
const BOARD = 0.16
const SECTIONS = 9

export function buildBook({ slab, grid }: MeshBuilder, { size: [width, height, depth], cloth, ribbon }: Binding) {
  for (const y of [BOARD / 2, height - BOARD / 2]) {
    slab([0, y, 0], { size: [width, BOARD, depth], radius: 0.41, bevel: 0.072, rgb: cloth, material: MATERIAL.cloth })
  }
  const thickness = (height - 2 * BOARD) / SECTIONS
  for (let i = 0; i < SECTIONS; i++) {
    const inset = 0.1 * sin((PI * (i + 0.5)) / SECTIONS) + 0.032 * sin(i * 5)
    slab([-0.09, BOARD + (i + 0.5) * thickness, 0], {
      size: [width - 0.44 - inset, thickness, depth - 0.54], radius: 0.21, bevel: 0.018,
      rgb: i % 2 ? 0xf5ebd9 : 0xfff4e3, material: MATERIAL.pages, steps: 4,
    })
  }
  slab([0.33 - width / 2, height / 2, 0], { size: [0.74, height, depth - 0.026], radius: 0.35, bevel: 0.29, rgb: cloth, material: MATERIAL.cloth })
  for (const inset of [0.52, 0.59]) {
    slab([inset - width / 2, height + 0.006, 0], { size: [0.034, 0.012, depth - 0.18], radius: 0.016, bevel: 0.004, rgb: 0x614335, material: MATERIAL.cloth })
  }
  // Ленточка-закладка огибает страницы и ложится на стол
  grid(6, 18, ribbon, MATERIAL.ribbon, (u, t) => {
    const curve = t * t * (3 - 2 * t)
    return [[
      1.8 + (u - 0.5) * 0.68 - 1.24 * curve,
      0.055 + 0.48 * height * (1 - curve) + 0.043 * sin(PI * u),
      depth / 2 - 0.34 + 2.03 * t + 0.17 * abs(2 * u - 1) * t,
    ], [0.13 * cos(PI * u), 1, 0.34 * sin(PI * t)]]
  })
}

export function buildMug({ revolve, plate }: MeshBuilder, { tube, oval }: Curves) {
  revolve([
    [0, 0.096], [2.44, 0.096], [2.61, 0], [2.84, 0], [2.91, 0.095], [2.96, 0.22],
    [3.23, 0.42], [3.46, 0.92], [3.7, 1.7], [4.1, 4.68], [4.23, 7.72], [4.23, 8.19], [4.216, 8.274],
    [4.155, 8.341], [4.09, 8.372], [4.031, 8.367], [3.972, 8.323], [3.936, 8.238],
    [3.91, 7.85], [3.75, 4.71], [3.26, 1.89], [0, 1.43],
  ], CREAM, MATERIAL.cup, 96)
  tube(
    (u) => [3.9 + 3.03 * sin(PI * u) - 0.24 * u, 4.42 + 2.45 * cos(PI * u), 0],
    (u) => 0.407 + 0.257 * abs(2 * u - 1) ** 5,
    { rgb: CREAM, material: MATERIAL.handle, steps: 44, sides: 16 },
  )
  for (const [x, y] of [[4.13, 6.86], [3.68, 1.97]] as const) {
    oval([x, y, 0], [1, 0, 0], { width: 0.625, height: 0.49, rgb: CREAM, material: MATERIAL.handle, steps: 16 })
  }
  plate([0, 7.19, 0], { width: 7.82, depth: 7.82, radius: 3.91, rgb: 0x7d3617, material: MATERIAL.coffee, steps: 24 })
}

// Части ручки вдоль оси: начало, конец, радиусы и цвет
type PenPart = [from: number, to: number, start: number, end: number, rgb: number]
const PEN_BODY: PenPart[] = [
  [-7.23, -6.86, 0.032, 0.104, 0x473238],
  [-6.86, -6.74, 0.11, 0.143, GOLD],
  [-6.86, -5.95, 0.104, 0.444, GOLD],
  [-5.95, 1.9, 0.444, 0.514, 0x74042f],
  [-5.96, -5.84, 0.454, 0.454, GOLD],
  [1.64, 1.71, 0.522, 0.522, GOLD],
  [1.9, 2.09, 0.527, 0.535, GOLD],
  [2.09, 6.46, 0.536, 0.52, 0x720c3a],
  [6.46, 6.85, 0.527, 0.32, GOLD],
]
const PEN_RING: PenPart = [6.23, 6.31, 0.534, 0.534, GOLD]

export function buildPen({ tube, oval }: Curves) {
  const part = ([from, to, start, end, rgb]: PenPart) => tube(
    (t) => [from + (to - from) * t, 0.54, 0],
    (t) => start + (end - start) * t,
    { rgb, material: MATERIAL.gold, steps: 2, sides: 24 },
  )
  PEN_BODY.forEach(part)
  oval([6.85, 0.54, 0], [1, 0, 0], { width: 0.32, height: 0.14, rgb: GOLD, material: MATERIAL.gold })
  part(PEN_RING)
  tube((t) => [6.48 - t * 3.62, 1.04 + 0.14 * sin(PI * t), 0.19], (t) => 0.105 - 0.036 * t, { rgb: GOLD, material: MATERIAL.gold, steps: 16, sides: 8 })
  oval([2.92, 1.04, 0.19], [1, 0, 0], { width: 0.111, height: 0.178, rgb: GOLD, material: MATERIAL.gold, steps: 9 })
}

const lensPoint = (side: number, angle: number): Vector =>
  [side * (3.72 + 2.88 * cos(angle)), 1.226 - 1.054 * sin(angle), 2.43 * sin(angle) - 0.12 * cos(2 * angle)]

export function buildGlasses({ slab }: MeshBuilder, { tube, oval }: Curves) {
  for (const side of SIDES) {
    tube((t) => lensPoint(side, TAU * t), (t) => 0.101 + 0.048 * max(0, -sin(TAU * t)), { rgb: TORTOISE, material: MATERIAL.tortoise, steps: 64, sides: 8 })
    slab([6.73 * side, 1.218, -0.074], { size: [0.74, 0.34, 0.481], radius: 0.13, bevel: 0.075, rgb: TORTOISE, material: MATERIAL.tortoise })
    slab([6.84 * side, 1.223, -0.064], { size: [0.22, 0.358, 0.504], radius: 0.089, bevel: 0.035, rgb: GOLD, material: MATERIAL.gold })
    oval([side * 6.62, 1.402, -0.063], [0, 1, 0], { width: 0.088, height: 0.034, rgb: GOLD, material: MATERIAL.gold })
    const temple = spline([
      [6.73 * side, 1.16, 0], [6.62 * side, 0.56, 0.11], [5.9 * side, 0.22, 0.28],
      [-3.6 * side, 0.18, side * 0.69], [-6.4 * side, 0.18, side * 1.55], [-7 * side, 0.16, side * 1.67],
    ])
    tube(temple, (t) => 0.098 + 0.077 * motion.ease(t, 0.5, 0.76), { rgb: TORTOISE, material: MATERIAL.tortoise, steps: 36, sides: 8 })
    tube((t) => temple(0.21 + 0.156 * t), () => 0.105, { rgb: GOLD, material: MATERIAL.gold, steps: 9, sides: 8 })
    oval([side * 1.01, 0.851, 0.64], [0, -0.4, 1], { width: 0.164, height: 0.433, rgb: 0xd8b38f, material: MATERIAL.gold })
  }
  tube((t) => [(t - 0.5) * 1.88, 1.376 + 0.245 * sin(PI * t), -0.424 - 0.56 * sin(PI * t)], () => 0.09, { rgb: 0x97683c, material: MATERIAL.gold, steps: 20, sides: 8 })
}

export function buildLenses({ grid }: MeshBuilder) {
  for (const side of SIDES) {
    grid(64, 4, 0xd4e8fb, MATERIAL.lens, (u, v) => {
      const [x, y, z] = lensPoint(side, TAU * u)
      return [
        [side * 3.72 + v * (x - side * 3.72), 1.226 + v * (y - 1.226) + 0.17 * (1 - v * v), v * z],
        [0.147 * side * v * cos(TAU * u), 1, 0.432 + 0.176 * v * sin(TAU * u)],
      ]
    })
  }
}
