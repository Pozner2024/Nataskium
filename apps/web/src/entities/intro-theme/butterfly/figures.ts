// Бабочки на развороте книги: где каждая напечатана и куда она попадает на экране
import { dot, type Vector } from './math'
import { activityCamera, motion } from './motion'

export type Figure = {
  index: number
  x: number
  y: number
  width: number
  height: number
  // Ось тела, половина его ширины и высота головы — в долях плитки спрайта
  axis: number
  hinge: number
  head: number
  inkHeight: number
}

// Рисунки на иллюстрации в точках 1536 × 896 в порядке спрайтов: x, y, ширина, высота, затем ось, половина тела, голова
const PRINTED = [
  [49, 78, 351, 236, 0.494, 0.028, 0.374],
  [425, 91, 299, 208, 0.499, 0.015, 0.442],
  [39, 335, 355, 231, 0.506, 0.026, 0.42],
  [403, 340, 335, 224, 0.509, 0.029, 0.4],
  [43, 588, 350, 252, 0.496, 0.029, 0.39],
  [405, 605, 332, 222, 0.503, 0.024, 0.405],
  [812, 80, 303, 207, 0.497, 0.023, 0.42],
  [1194, 80, 307, 211, 0.499, 0.027, 0.409],
  [808, 340, 319, 204, 0.51, 0.025, 0.409],
  [1194, 340, 306, 206, 0.508, 0.028, 0.404],
  [812, 607, 310, 222, 0.503, 0.024, 0.367],
] as const
const LEAF_PIXELS = 768
const PAGE_PIXELS = 896
const TILE_MARGIN = 224 / 212
const LANDED_INK_RATIO = 0.61

// Последняя — прилетевшая бабочка
export const LANDED = PRINTED.length
export const ALL_FIGURES = (1 << (PRINTED.length + 1)) - 1

export function projectFigures(width: number, height: number): Figure[] {
  const end = motion.duration
  const pose = activityCamera(motion.sourceTime(end), width, height, end)
  const { top, x, z, leaf, depth } = motion.spread

  function project(point: Vector): [number, number] {
    const d: Vector = [point[0] - pose.eye[0], point[1] - pose.eye[1], point[2] - pose.eye[2]]
    const f = (height * pose.lens * 0.5) / dot(d, pose.forward)
    return [width * 0.5 + dot(d, pose.right) * f, height * 0.5 - dot(d, pose.up) * f]
  }

  // Страницы выгнуты у корешка так же, как в геометрии книги
  function page(u: number, v: number): [number, number] {
    const t = u / LEAF_PIXELS - 1
    const y = top - 0.0155 * Math.exp(-Math.abs(t) * 36) + 0.0045 * Math.exp(-Math.abs(t) * 12)
    return project([x + leaf * t, y + 0.0003, z + depth * (0.5 - v / PAGE_PIXELS)])
  }

  const figures = PRINTED.map(([u, v, w, h, axis, hinge, head], index): Figure => {
    const [cx, cy] = page(u + w / 2, v + h / 2)
    const span = (page(u + w, v + h / 2)[0] - page(u, v + h / 2)[0]) * TILE_MARGIN
    const tall = ((page(u + w / 2, v + h)[1] - page(u + w / 2, v)[1]) * TILE_MARGIN * w) / h
    return { index, x: cx, y: cy, width: span, height: tall, axis, hinge, head, inkHeight: (tall * h) / w }
  })
  const [bx, by] = project(pose.bug)
  const tip = project([pose.bug[0] + motion.halfSpan, pose.bug[1], pose.bug[2]])
  const size = (tip[0] - bx) * 2 * TILE_MARGIN
  figures.push({ index: LANDED, x: bx, y: by, width: size, height: size, axis: 0.5, hinge: 0.025, head: 0.39, inkHeight: size * LANDED_INK_RATIO })
  return figures
}
