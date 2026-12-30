// Ветка сакуры над столом и цветы в вазе. Порядок построения менять нельзя: случайные числа идут из одного ряда (flowers.ts)
import type { Vector } from '../../stage/mesh'
import { motion } from '../motion'
import { add, spline, unit, type Curves } from './curves'
import { FACING, GOLDEN_ANGLE, type Flowers } from './flowers'
import { MATERIAL } from './mesh'

type Path = (t: number) => Vector
// Пучок цветов: место вдоль ветки, сколько цветов и их размер
type Spray = [t: number, count: number, size: number]

const { cos, sin, max } = Math
const BARK = 0x614033
const UP: Vector = [0, 1, 0]
// Точки веток заданы вдоль перил: x — вправо, y — вверх, z — к зрителю
const place = ([x, y, z]: Vector): Vector => [0.6 * x - 0.8 * z, y, 0.8 * x + 0.6 * z]
const unplace = ([x, y, z]: Vector): Vector => [0.6 * x + 0.8 * z, y, -0.8 * x + 0.6 * z]

export function buildBranches({ random, between, noise, twig, foliage, closedBud, flower, spray }: Flowers, { tube, oval }: Curves) {
  function limb(points: Vector[], width: number, sprays: Spray[] = []) {
    const path = spline(points.map(place))
    const thickness = (t: number) => max(0.063, width * (1 - 0.89 * t)) * (1 + 0.084 * sin(54 * t) + 0.048 * sin(89 * t))
    tube(path, thickness, { rgb: BARK, material: MATERIAL.wood, steps: points.length * 7, sides: 9 })
    for (const [t, count, size] of sprays) spray(path(t), count, size)
    return path
  }

  // Ветка, которая начинается в точке другой ветки
  function offshoot(parent: Path, t: number, points: Vector[], width: number, sprays: Spray[]) {
    return limb([unplace(parent(t)), ...points], width, sprays)
  }

  // Пучки молодых листьев у сочленений старых веток
  function leafFan(path: Path, fraction: number, length: number) {
    const base = path(fraction)
    const tip = add(base, unit([noise(), noise(), noise()]), length)
    twig(base, tip, 0.118, 0.45 * noise())
    for (let i = 0; i < 4; i++) {
      const t = i * GOLDEN_ANGLE
      foliage(tip, unit([cos(t), noise() * 1.6, sin(t)]), between(0.74, 2.28))
    }
    const axis = unit(add(tip, base, -1))
    closedBud(add(tip, axis, 0.24), axis, 0.96, 0xad3f54)
  }

  // Главная ветка над столом
  const crown = limb([[59, 27, -10], [37, 45, -10], [25, 59, -8], [11, 72, -4],
    [-9, 87, -7], [-22, 78, -9], [-33, 65, -4], [-46, 58, 3]], 1.04,
  [[0.37, 3, 3.6], [0.52, 4, 3.1], [0.64, 4, 3.7], [0.79, 3, 2.8], [0.92, 3, 2.7]])
  const hero = offshoot(crown, 0.433, [[5, 70, -5], [-2, 67, -3], [-7.2, 62, -0.4]], 0.44,
    [[0.32, 3, 2.65], [0.69, 2, 2.33]])
  flower(motion.blossom, FACING, 3.85, true)
  offshoot(hero, 0.58, [[-7, 66, -2], [-13, 64, -1], [-16, 60, -2]], 0.18,
    [[0.68, 2, 2.25], [1, 1, 2.9]])
  offshoot(crown, 0.32, [[14, 62, -6], [9, 54, -5], [5, 53, -6], [0.2, 45, -2]], 0.245,
    [[0.28, 2, 3.25], [0.69, 3, 2.9], [1, 3, 2.4]])
  offshoot(crown, 0.76, [[-30, 65, -7], [-32, 54, -7], [-42, 48, -9]], 0.28,
    [[0.42, 3, 3.3], [0.82, 4, 2.6]])
  offshoot(crown, 0.22, [[36, 57, 8], [33, 72, 10], [14, 86, 20], [-8, 92, 22]], 0.49,
    [[0.18, 3, 3.5], [0.43, 4, 3.8], [0.77, 3, 3.1]])
  // Три срезанные ветки в узком горле вазы
  const stems = limb([[26.6, 10, 1.2], [27.2, 17, 1.1], [29.3, 30, 0.1], [27, 38, 0], [31, 47, -1]],
    0.32, [[0.5, 3, 2], [0.79, 3, 2.8], [1, 3, 2]])
  offshoot(stems, 0.38, [[24.5, 26, 0], [22.7, 32, -1], [18.8, 35, -1]], 0.23,
    [[0.42, 2, 2.15], [0.79, 3, 2.55], [1, 2, 2]])
  limb([[26.4, 10.1, 1.7], [26, 15, 1.4], [23.9, 20, 1], [21, 22, 2.9]], 0.22,
    [[0.65, 2, 2.36], [1, 2, 1.94]])
  limb([[27.2, 10.1, 1], [28, 14, 0.8], [33, 19, 0.3], [36, 28, -0.8]], 0.26,
    [[0.62, 3, 1.8], [0.98, 3, 2.25]])
  // Ветки второго порядка: молодые побеги, бутоны и мелкие розетки
  const upper = offshoot(crown, 0.275, [[21, 64, -7], [5, 77, -9], [-9, 78, -6], [-19, 76, -6],
    [-24, 70, -5], [-30, 66, -4]], 0.49, [[0.18, 3, 2.1], [0.54, 2, 2], [0.69, 4, 2.4], [1, 3, 2.12]])
  const fork = offshoot(crown, 0.29, [[18, 60, -8], [11, 60.5, -9], [6, 57, -8], [1, 56, -6]],
    0.195, [[0.22, 3, 2.7], [0.8, 2, 2], [1, 2, 2.45]])
  offshoot(fork, 0.72, [[6, 54, -8], [6.8, 51, -7], [5.4, 47.8, -6], [2.4, 46, -4]], 0.119, [[0.49, 2, 1.72]])
  const side = offshoot(stems, 0.37, [[31, 26, 2], [32, 34, 3], [30, 39, 4]], 0.164,
    [[0.56, 4, 2.05], [0.88, 3, 2.6], [1, 3, 2.1]])
  offshoot(side, 0.45, [[25, 32, 3], [24.6, 37, 5], [19.9, 38, 6]], 0.177,
    [[0.44, 3, 2.05], [0.78, 4, 1.9]])
  offshoot(hero, 0.23, [[5, 68, -2], [8, 66, -1]], 0.136, [[0.7, 2, 1.78]])
  for (const [path, nodes] of [[crown, 19], [upper, 11], [fork, 4], [stems, 6], [side, 4], [hero, 3]] as [Path, number][]) {
    for (let i = 0; i < nodes; i++) {
      const node = path(between(0.16, 0.95))
      const outwards: Vector = [noise(), noise(), noise()]
      const tip = add(node, outwards, between(1.4, 4.1))
      twig(node, tip, between(0.067, 0.13), 0.33 * noise())
      oval(tip, unit(outwards), { width: 0.185, height: 0.36, rgb: 0x75502f, material: MATERIAL.bud })
      if (random() < 0.83) foliage(tip, unit(add(outwards, UP, 0.18)), between(1.36, 3.56))
      if (random() < 0.65) foliage(tip, unit([noise(), noise(), noise()]), between(1.45, 3.15))
    }
  }
  const hanging = offshoot(fork, 0.38, [[10, 58, -8], [5, 53, -8], [-1, 52.3, -6], [-5, 53, -5]], 0.143,
    [[0.16, 3, 2.3], [0.94, 2, 1.86]])
  for (const [t, length, direction] of [[0.46, 3.35, -1], [0.62, 2.4, 1], [0.82, 3.6, -1]] as const) {
    const base = hanging(t)
    const down = unit([0.24 * direction, -0.9, 0.29 * direction])
    const tip = add(base, down, length)
    twig(base, tip, 0.088, 0.24)
    closedBud(tip, down, 2.62, direction > 0 ? 0xcb2354 : 0xf67699)
  }
  offshoot(stems, 0.25, [[28.7, 23, -2.6], [28.8, 30, -4.2], [25.5, 36, -4.5]], 0.156,
    [[0.36, 3, 2.12], [0.65, 3, 2.37], [1, 3, 2.21]])
  offshoot(crown, 0.68, [[-19, 77, 1], [-26, 73, 4], [-29, 66, 4]], 0.22,
    [[0.19, 3, 2.11], [0.65, 3, 2.74], [1, 2, 2.4]])
  const openingSprig = offshoot(upper, 0.39, [[3.5, 74.4, -7.3], [2.4, 71.8, -6.6], [-0.36, 70.7, -5.8],
    [-2.3, 70.3, -6.4], [-4.6, 71.1, -6]], 0.186, [[0.32, 3, 2.3], [0.92, 3, 2.36]])
  const knot = openingSprig(0.6)
  const earlyFlower = place([0.35, 68.15, -5.08])
  twig(knot, earlyFlower, 0.108, 0.22)
  flower(earlyFlower, unit([-0.28, -0.41, 0.87]), 2.88)
  foliage(knot, unit([-0.18, 0.8, -0.51]), 3.38)
  offshoot(crown, 0.33, [[23.4, 60.7, -3.1], [29.3, 56.4, -1.6], [36, 51, 0.92]], 0.218,
    [[0.15, 3, 2.75], [0.48, 3, 2.67], [0.77, 3, 2.6]])
  for (const t of [0.235, 0.282, 0.306, 0.398, 0.54, 0.64, 0.689, 0.743]) leafFan(crown, t, between(1.13, 3.66))
  for (const t of [0.142, 0.287, 0.39, 0.648, 0.88]) leafFan(stems, t, between(1.08, 2.57))
  leafFan(hanging, 0.34, 1.35)
  leafFan(openingSprig, 0.84, 1.82)
  // Ствол уходит за край террасы: на широком экране ветка не обрывается в воздухе
  const trunk = spline(([[59, 27, -10], [80, 13, -9], [106, 8, -6], [138, 14, -2], [175, 30, 2]] satisfies Vector[]).map(place))
  tube(trunk, (t) => 1.04 + 1.9 * t, { rgb: BARK, material: MATERIAL.wood, steps: 36, sides: 9 })
  for (const [t, count, size] of [[0.1, 4, 3.1], [0.21, 4, 3.4], [0.33, 3, 3.2], [0.46, 4, 3.4]] as Spray[]) spray(trunk(t), count, size)
  for (const t of [0.15, 0.27, 0.4]) leafFan(trunk, t, 3)
}
