// Ноутбук: корпус с клавиатурой и крышка с дисплеем
import { motion } from '../motion'
import { MATERIAL, type MeshBuilder } from './mesh'

const SILVER = 0xdad7d5
const INK = 0x29272b
const KEYBOARD_WIDTH = 27.84
const KEY_GAP = 0.16
const KEYS_PER_ATLAS_ROW = 16
const ones = (count: number): number[] => Array.from({ length: count }, () => 1)
// Ширина клавиш в каждом ряду
const ROWS = [
  [1.32, ...ones(12), 1.3],
  [...ones(13), 1.65],
  [1.44, ...ones(12), 1.21],
  [1.69, ...ones(11), 1.96],
  [2.13, ...ones(10), 2.52],
  [1, 1, 1, 1.25, 5.15, 1.25, 1, 1, 1, 1],
]

export function buildLaptopBase({ slab, plate }: MeshBuilder) {
  slab([0, 0.15, 0.1], { size: [31.8, 0.26, 20.7], radius: 1.35, bevel: 0.1, rgb: 0x443c36 })
  slab([0, 0.65, 0.1], { size: [33.6, 1.14, 22.4], radius: 1.24, bevel: 0.46, rgb: SILVER, material: MATERIAL.metal })
  slab([0, 0.98, 0.12], { size: [33.58, 0.5, 22.38], radius: 1.23, bevel: 0.12, rgb: SILVER, material: MATERIAL.metal })
  plate([0, 1.249, 6.17], { width: 13.2, depth: 8.17, radius: 0.52, rgb: 0x736c67 })
  plate([0, 1.263, 6.17], { width: 13.07, depth: 8.04, radius: 0.46, rgb: 0xcac7c5, material: MATERIAL.metal })
  slab([0, 1.22, -4.04], { size: [28.4, 0.07, 10.72], radius: 0.45, bevel: 0.03, rgb: 0x645e5b })
  for (const side of [-1, 1]) {
    plate([side * 15.3, 1.249, -4.04], { width: 1.42, depth: 10.47, radius: 0.15, rgb: 0x898380, material: MATERIAL.speaker })
    for (const z of [-8.65, -7.12]) {
      slab([side * 16.79, 0.79, z], { size: [0.04, 0.36, 1.02], radius: 0.016, bevel: 0.009, rgb: INK })
      slab([side * 16.817, 0.79, z], { size: [0.02, 0.08, 0.72], radius: 0.008, bevel: 0, rgb: 0xa9a3a0 })
    }
  }
  slab([0, 1.26, -10.25], { size: [28.5, 0.4, 0.86], radius: 0.27, bevel: 0.12, rgb: INK })
  for (const x of [-14.45, 14.45]) {
    slab([x, 1.25, -10.24], { size: [2.85, 0.56, 0.94], radius: 0.33, bevel: 0.23, rgb: SILVER, material: MATERIAL.metal })
  }
  ROWS.forEach((row, j) => {
    const unit = KEYBOARD_WIDTH / row.reduce((sum, size) => sum + size)
    const z = j === 0 ? -8.66 : -7.16 + 1.84 * (j - 1)
    const depth = j === 0 ? 0.97 : 1.67
    let left = -KEYBOARD_WIDTH / 2
    row.forEach((size, i) => {
      const width = size * unit - KEY_GAP
      const x = left + width / 2 + KEY_GAP / 2
      slab([x, 1.346, z], { size: [width, 0.18, depth], radius: 0.235, bevel: 0.073, rgb: 0x26242a, steps: 4 })
      plate([x, 1.441, z], {
        width: width - 0.19, depth: depth - 0.17, radius: 0.13, rgb: 0x28272b, material: MATERIAL.firstKey + j * KEYS_PER_ATLAS_ROW + i, steps: 4,
      })
      left += size * unit
    })
  })
}

export function buildLaptopLid({ slab, plate }: MeshBuilder) {
  const height = motion.lidHeight
  const [width, depth] = motion.display
  slab([0, 0.09, height / 2], { size: [33.58, 0.56, height], radius: 1.2, bevel: 0.226, rgb: SILVER, material: MATERIAL.metal })
  plate([0, -0.196, height / 2], { width: 33.16, depth: height - 0.36, radius: 1.02, rgb: 0x0d0e13, material: MATERIAL.lidFrame, isFacingDown: true })
  plate([0, motion.glass, height * 0.51], { width, depth, radius: 0.55, rgb: 0x15151a, material: MATERIAL.display, isFacingDown: true })
  // Камера над дисплеем
  plate([0, -0.207, height - 0.464], { width: 0.275, depth: 0.275, radius: 0.137, rgb: 0x303138, material: MATERIAL.metal, isFacingDown: true })
  plate([0, -0.208, height - 0.464], { width: 0.18, depth: 0.18, radius: 0.09, rgb: 0x111424, isFacingDown: true })
}
