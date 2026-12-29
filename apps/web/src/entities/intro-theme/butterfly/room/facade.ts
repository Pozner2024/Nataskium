// Фасад снаружи и книга, на которой бабочка заканчивает полёт
import { TAU, type Vector } from '../math'
import { motion } from '../motion'
import { MATERIAL, type Mesh } from './mesh'

const { cos, sin } = Math
const LIMESTONE = 0xe6d7bd
const PORCELAIN = 0xfff9ed
const IRON = 0x323331
const LINEN = 0x374b40
const PAPER = 0xf8ebd3
const FACADE_X = -3.825
const PAGE_STRIPS = 48
const LOOP_SEGMENTS = 14

export function addFacade({ quad, box, finishGroup }: Mesh) {
  function stone(y: number, z: number, height: number, length: number, out = 0.1, tone = LIMESTONE) {
    box(FACADE_X - out * 0.5, y, z, out, height, length, tone, MATERIAL.stone)
  }

  function balcony(z: number, hasGlass: boolean) {
    for (const y of [0.941, 1.046, 1.298]) box(-4.071, y, z, 0.029, 0.022, 2.058, IRON, MATERIAL.metal)
    box(-4.071, 1.333, z, 0.054, 0.029, 2.111, IRON, MATERIAL.metal)
    for (let j = 0; j <= 10; j++) {
      const offset = z - 1.01 + j * 0.202
      box(-4.071, 1.104, offset, 0.017, 0.427, 0.017, IRON, MATERIAL.metal)
      if (hasGlass || j === 10) continue
      const loop = (t: number, r: number): Vector => [-4.076, 1.176 + r * 0.111 * sin(t), offset + 0.101 + r * 0.085 * cos(t)]
      for (let k = 0; k < LOOP_SEGMENTS; k++) {
        const a = (k * TAU) / LOOP_SEGMENTS
        const b = ((k + 1) * TAU) / LOOP_SEGMENTS
        quad(loop(a, 1), loop(b, 1), loop(b, 0.897), loop(a, 0.897), IRON, MATERIAL.metal)
      }
    }
  }

  function bay(i: number) {
    const z = 2.5 * i
    // В классе четыре окна: у остальных снаружи глухое стекло
    const hasGlass = i < 0 || i > 3
    stone(2.283, z - 1.25, 2.92, 0.584, 0.1)
    stone(0.196, z, 0.164, 2.414, 0.138, 0xdbccb5)
    stone(0.087, z, 0.072, 2.472, 0.18)
    stone(-0.027, z, 0.152, 2.291, 0.209, 0xf2e5cf)
    stone(-0.128, z, 0.055, 2.33, 0.24)
    box(-3.944, -1.62, z, 0.068, 2.853, 1.796, 0x736d64, MATERIAL.metal)
    box(-3.99, -1.62, z, 0.05, 2.85, 0.055, PORCELAIN)
    for (const s of [-1, 1]) {
      stone(-1.61, z + s * 0.978, 2.925, 0.176, 0.196)
      stone(0.527, z + s * 0.871, 0.355, 0.183, 0.22, 0xcdb999)
      box(-3.92, 1.299, z + s * 1.013, 0.32, 0.034, 0.034, IRON, MATERIAL.metal)
    }
    if (hasGlass) {
      box(-3.775, 2.29, z, 0.078, 2.926, 1.94, 0x8097a0, MATERIAL.metal)
      box(-3.836, 2.25, z, 0.051, 2.93, 0.061, PORCELAIN)
      for (const y of [1.83, 2.77]) box(-3.841, y, z, 0.051, 0.056, 1.916, PORCELAIN)
    }
    for (const s of [-1, 1]) {
      stone(2.302, z + s * 1.038, 2.922, 0.157, 0.157, 0xf2e5cf)
      stone(2.302, z + s * 0.965, 2.894, 0.026, 0.186, PORCELAIN)
      stone(2.302, z + s * 1.114, 2.894, 0.039, 0.18)
      stone(3.606, z + s * 1.054, 0.211, 0.157, 0.214)
      stone(0.953, z + s * 1.056, 0.205, 0.152, 0.19, 0xdac6a6)
    }
    stone(0.824, z, 0.125, 2.288, 0.307, PORCELAIN)
    stone(0.749, z, 0.058, 2.207, 0.257)
    stone(3.677, z, 0.111, 2.263, 0.188, 0xf7edd9)
    stone(3.75, z, 0.055, 2.318, 0.223, PORCELAIN)
    stone(3.768, z, 0.219, 0.248, 0.251)
    stone(3.637, z, 0.055, 0.186, 0.266)
    balcony(z, hasGlass)
    finishGroup()
  }

  stone(-2.52, 2.5, 6.4, 27, 0.09)
  stone(0.485, 2.5, 0.12, 27, 0.207)
  stone(0.59, 2.5, 0.094, 27, 0.156)
  stone(0.72, 2.5, 0.173, 27, 0.129)
  stone(6.97, 2.5, 6.45, 27, 0.09)
  stone(3.77, 2.5, 0.091, 27, 0.18)
  stone(3.865, 2.5, 0.088, 27, 0.235)
  stone(3.94, 2.5, 0.04, 27, 0.274)
  finishGroup()
  for (let i = -4; i <= 6; i++) bay(i)
}

export function addSpread({ quad, box, finishGroup }: Mesh) {
  const { x, z, leaf, depth, top } = motion.spread
  const half = depth * 0.5
  const edge = (u: number, h: number, v: number): Vector => [x + u, h, z + v]
  for (const s of [-1, 1]) {
    const page = (u: number, v: number) => edge(s * u * leaf, top - 0.0155 * Math.exp(-u * 36) + 0.0045 * Math.exp(-u * 12), v * half)
    quad(edge(s * leaf, 0.800, half), edge(s * leaf, 0.800, -half), page(1, -1), page(1, 1), PAPER, MATERIAL.pageEdge)
    // Разворот — одна картинка: на каждую страницу приходится её половина
    const du = s < 0 ? -0.5 : 0.5
    for (let i = 0; i < PAGE_STRIPS; i++) {
      const a = i / PAGE_STRIPS
      const b = (i + 1) / PAGE_STRIPS
      quad(page(a, 1), page(b, 1), page(b, -1), page(a, -1), PAPER, MATERIAL.spread, du / PAGE_STRIPS, 1, 0.5 + a * du, 0)
      for (const end of [-1, 1]) {
        quad(edge(s * a * leaf, 0.802, half * end), edge(s * b * leaf, 0.802, half * end), page(b, end), page(a, end), PAPER, MATERIAL.pageEdge)
      }
    }
  }
  finishGroup('paper')
  for (const s of [-1, 1]) {
    for (let j = 3; j >= 0; j--) {
      const w = leaf - 0.006 + j * 0.0013
      box(...edge(s * (w + 0.029) * 0.5, 0.8025 + j * 0.005, 0), w - 0.029, 0.005, depth - 0.004 + j * 0.001, j % 2 ? PAPER : 0xe8dac0, MATERIAL.pageEdge)
    }
  }
  box(x, 0.7975, z, leaf * 2 + 0.018, 0.005, depth + 0.019, LINEN, MATERIAL.cloth)
  box(x, 0.806, z, 0.018, 0.015, depth + 0.002, LINEN, MATERIAL.cloth)
  const ribbon = (d: number, h: number, u: number) => edge(u - 0.012 - 0.24 * d, h, -half - d)
  quad(ribbon(-0.092, 0.814, 0), ribbon(-0.092, 0.814, 0.013), ribbon(0.012, 0.814, 0.013), ribbon(0.012, 0.814, 0), 0xa85134, MATERIAL.cloth)
  quad(ribbon(0.012, 0.814, 0), ribbon(0.012, 0.814, 0.013), ribbon(0.036, 0.797, 0.013), ribbon(0.036, 0.797, 0), 0x823820, MATERIAL.cloth)
  quad(ribbon(0.036, 0.797, 0), ribbon(0.036, 0.797, 0.013), ribbon(0.1, 0.796, 0.013), ribbon(0.095, 0.796, 0), 0xb55032, MATERIAL.cloth)
  finishGroup()
}
