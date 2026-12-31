// Ближний шкаф слева, мимо которого проходит камера: ровные полки и объёмные корешки
import type { Vector } from '../stage/mesh'
import { addSheet, createSheets, MATERIAL, STRIDE, type Material, type Sheets } from './sheet'

type Range = readonly [number, number]

// Размеры шкафа — в своих единицах; на место его ставит place
const FRONT = -7.6
const LENGTH: Range = [-15.2, -5.8]
const DEPTH = 2.6
const HEIGHT: Range = [-2.2, 9]
const LEVELS = [-1.9, 1.5, 4.9, 8.3]
const BOARD = 0.13
const COLORS = 6
// Последний цвет — тканевые обложки: у них корешок гладкий, без валиков
const CLOTH_COLOR = COLORS - 1
// Доли высоты корешка: кромки чуть утоплены. Валики — там же, где их ждёт шейдер
const PLAIN_ROWS = [[0, -0.03], [0.012, 0], [0.988, 0], [1, -0.03]] as const
const HUBS = [0.12, 0.28, 0.46, 0.64, 0.82]
const HUB_PROFILE = [[-0.011, 0], [-0.006, 0.011], [0, 0.015], [0.006, 0.011], [0.011, 0]] as const
const HUB_ROWS = HUBS.flatMap((at) => HUB_PROFILE.map(([shift, bulge]) => [at + shift, bulge] as const))
const LEATHER_ROWS = [...PLAIN_ROWS.slice(0, 2), ...HUB_ROWS, ...PLAIN_ROWS.slice(2)]
const ARC_STEPS = 12
// Шкаф стоит вдоль пути камеры, чуть развёрнут к столу
const PLACE = { scale: 0.55, angle: 0.37, corner: [-6.62, -15.75, 2.36] }

function chance(k: number) {
  const value = Math.sin(k * 91.7 + 4.1) * 43758.5453
  return value - Math.floor(value)
}

// Коробка без задней стенки и дальнего торца: их не видно
function addBox(shelf: Sheets, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, material: Material, extra = 0) {
  const faces: Vector[][][] = [
    [[[x1, y0, z0], [x1, y1, z0]], [[x1, y0, z1], [x1, y1, z1]]],
    ...[z1, z0].map((z): Vector[][] => [[[x0, y0, z], [x0, y1, z]], [[x1, y0, z], [x1, y1, z]]]),
    ...[y0, y1].map((y): Vector[][] => [[[x0, y, z0], [x1, y, z0]], [[x0, y, z1], [x1, y, z1]]]),
  ]
  for (const face of faces) addSheet(shelf, face, (i, j) => [i, j], material, () => extra)
}

// Скруглённая рейка по краю полки
function addRail(shelf: Sheets, z: number) {
  const rows = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 8 - 0.5) * Math.PI
    return LENGTH.map((y): Vector => [FRONT + 0.12 * Math.cos(angle), y, z + BOARD * Math.sin(angle)])
  })
  addSheet(shelf, rows, (i, j) => [i, j], MATERIAL.shelf)
}

type Book = { y: number; width: number; low: number; height: number; back: number; color: number }

function addBookSpine(shelf: Sheets, { y, width, low, height, back, color }: Book) {
  const profile = Array.from({ length: ARC_STEPS + 1 }, (_, i): Range => {
    const angle = (i / ARC_STEPS) * Math.PI
    return [Math.sin(angle), y + width * (0.5 - 0.485 * Math.cos(angle))]
  })
  const levels = Math.floor(color) === CLOTH_COLOR ? PLAIN_ROWS : LEATHER_ROWS
  const rows = levels.map(([q, bulge]) => profile.map(([arc, v]): Vector => [back + 0.11 * arc ** 0.7 + bulge * (bulge > 0 ? arc ** 0.5 : 1), v, low + height * q]))
  addSheet(shelf, rows, (i, j) => [i / ARC_STEPS, levels[j]![0]], MATERIAL.spine, () => color)
  addBox(shelf, [back - 1.9, back], [y + 0.02, y + width - 0.02], [low, low + height - 0.07], MATERIAL.spine, Math.floor(color))
}

// Книги стоят сериями: в серии один цвет и почти одна высота
function fillLevel(shelf: Sheets, z: number, level: number) {
  let y = LENGTH[0] + 0.12
  let left = 0
  let [color, height] = [0, 0]
  for (let k = level * 40; y < LENGTH[1] - 0.5; k++) {
    if (left-- <= 0) {
      left = 1 + Math.floor(chance(k + 0.3) * 4)
      color = Math.floor(chance(k + 0.7) * COLORS)
      height = 2.35 + chance(k + 0.1) * 0.5
    }
    const width = 0.42 + chance(k + 1) * 0.3
    if (y + width > LENGTH[1] - 0.08) return
    addBookSpine(shelf, {
      y, width, low: z + BOARD, height: height * (0.985 + 0.03 * chance(k + 1.4)), back: FRONT - 0.32 - 0.12 * chance(k + 1.2),
      color: color + 0.01 * Math.floor(chance(k + 1.9) * 40),
    })
    y += width + 0.012
  }
}

function place({ vertices }: Sheets) {
  const { scale, angle, corner: [x0, y0, z0] } = PLACE
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  for (let i = 0; i < vertices.length; i += STRIDE) {
    const x = (vertices[i]! - FRONT) * scale
    const y = (vertices[i + 1]! - LENGTH[0]) * scale
    const [nx, ny] = [vertices[i + 3]!, vertices[i + 4]!]
    vertices[i] = x0! + x * c + y * s
    vertices[i + 1] = y0! - x * s + y * c
    vertices[i + 2] = z0! + vertices[i + 2]! * scale
    vertices[i + 3] = nx * c + ny * s
    vertices[i + 4] = ny * c - nx * s
  }
}

export function buildShelf(): Sheets {
  const shelf = createSheets()
  const back = FRONT - DEPTH
  for (const y of [LENGTH[0] - 0.35, LENGTH[1]]) addBox(shelf, [back - 0.2, FRONT + 0.16], [y, y + 0.35], HEIGHT, MATERIAL.shelf)
  addBox(shelf, [back - 0.2, back], LENGTH, HEIGHT, MATERIAL.shelf, 1)
  LEVELS.forEach((z, level) => {
    addBox(shelf, [back, FRONT], LENGTH, [z - BOARD, z + BOARD], MATERIAL.shelf)
    addRail(shelf, z)
    if (level < LEVELS.length - 1) fillLevel(shelf, z, level)
  })
  place(shelf)
  return shelf
}
