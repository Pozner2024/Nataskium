// Ноутбук: алюминиевый корпус, клавиатура, трекпад и крышка с экраном
import { motion } from '../motion'
import { MATERIAL, type MeshBuilder } from './mesh'

const INK = 0x29272b
const SILVER = 0xc3c2c1
const SIDES = [-1, 1] as const
const KEYBOARD_WIDTH = 27.84
const KEY_GAP = 0.16
// Ширина клавиш в каждом ряду, в долях обычной
const KEY_ROWS = [
  [1.32, ...Array<number>(12).fill(1), 1.3],
  [...Array<number>(13).fill(1), 1.65],
  [1.44, ...Array<number>(12).fill(1), 1.21],
  [1.69, ...Array<number>(11).fill(1), 1.96],
  [2.13, ...Array<number>(10).fill(1), 2.52],
  [1, 1, 1, 1.25, 5.15, 1.25, 1, 1, 1, 1],
]

function buildKeys({ slab, plate }: MeshBuilder) {
  KEY_ROWS.forEach((row, j) => {
    const pitch = KEYBOARD_WIDTH / row.reduce((sum, size) => sum + size)
    const z = j === 0 ? -8.66 : -7.16 + 1.84 * (j - 1)
    const depth = j === 0 ? 0.97 : 1.67
    let x = -KEYBOARD_WIDTH / 2
    row.forEach((size, i) => {
      const width = size * pitch - KEY_GAP
      const middle = x + width / 2 + KEY_GAP / 2
      slab([middle, 1.346, z], { size: [width, 0.18, depth], radius: 0.235, bevel: 0.073, rgb: 0x26242a, steps: 4 })
      plate([middle, 1.441, z], { width: width - 0.19, depth: depth - 0.17, radius: 0.13, rgb: 0x28272b, material: MATERIAL.firstKey + j * 16 + i, steps: 4 })
      x += size * pitch
    })
  })
}

export function buildLaptopBase(mesh: MeshBuilder) {
  const { slab, plate } = mesh
  slab([0, 0.15, 0.1], { size: [31.8, 0.26, 20.7], radius: 1.35, bevel: 0.1, rgb: 0x443c36 })
  slab([0, 0.65, 0.1], { size: [33.6, 1.14, 22.4], radius: 1.24, bevel: 0.46, rgb: SILVER, material: MATERIAL.metal })
  slab([0, 0.98, 0.12], { size: [33.58, 0.5, 22.38], radius: 1.23, bevel: 0.12, rgb: SILVER, material: MATERIAL.metal })
  plate([0, 1.249, 6.17], { width: 13.24, depth: 8.21, radius: 0.53, rgb: 0x625e61 })
  plate([0, 1.263, 6.17], { width: 13.07, depth: 8.04, radius: 0.46, rgb: 0xb9b8b8, material: MATERIAL.metal })
  slab([0, 1.22, -4.04], { size: [28.4, 0.07, 10.72], radius: 0.45, bevel: 0.03, rgb: 0x645e5b })
  for (const side of SIDES) {
    plate([side * 15.3, 1.249, -4.04], { width: 1.42, depth: 10.47, radius: 0.15, rgb: 0x898380, material: MATERIAL.speaker })
    for (const z of [-8.65, -7.12]) {
      slab([side * 16.79, 0.79, z], { size: [0.04, 0.36, 1.02], radius: 0.016, bevel: 0.009, rgb: INK })
      slab([side * 16.817, 0.79, z], { size: [0.02, 0.08, 0.72], radius: 0.008, bevel: 0, rgb: 0xa9a3a0 })
    }
  }
  slab([0, 1.087, 11.298], { size: [6.68, 0.198, 0.056], radius: 0.027, bevel: 0.019, rgb: 0x766f6f, material: MATERIAL.metal })
  slab([0, 1.26, -10.25], { size: [28.5, 0.4, 0.86], radius: 0.27, bevel: 0.12, rgb: INK })
  for (const x of [-14.45, 14.45]) {
    slab([x, 1.25, -10.24], { size: [2.85, 0.56, 0.94], radius: 0.33, bevel: 0.23, rgb: SILVER, material: MATERIAL.metal })
  }
  buildKeys(mesh)
}

// Крышка лежит плашмя, открывает её шейдер
export function buildLaptopLid({ slab, plate }: MeshBuilder) {
  const { lidHeight, glass, display } = motion
  slab([0, 0.09, lidHeight / 2], { size: [33.58, 0.56, lidHeight], radius: 1.2, bevel: 0.226, rgb: SILVER, material: MATERIAL.metal })
  plate([0, -0.196, lidHeight / 2], { width: 33.16, depth: lidHeight - 0.36, radius: 1.02, rgb: 0x0d0e13, material: MATERIAL.lidFrame, isFacingDown: true })
  plate([0, glass, lidHeight * 0.51], { width: display[0], depth: display[1], radius: 0.55, rgb: 0x15151a, material: MATERIAL.display, isFacingDown: true })
  plate([0, -0.207, lidHeight - 0.464], { width: 0.275, depth: 0.275, radius: 0.137, rgb: 0x303138, material: MATERIAL.metal, isFacingDown: true })
  plate([0, -0.208, lidHeight - 0.464], { width: 0.18, depth: 0.18, radius: 0.09, rgb: 0x111424, isFacingDown: true })
}
