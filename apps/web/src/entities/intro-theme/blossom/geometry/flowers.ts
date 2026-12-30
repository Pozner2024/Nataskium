// Цветы, бутоны, листья и мелкие веточки. Случайные числа идут из одного ряда: от порядка вызовов зависит вся ветка
import type { Vector } from '../../stage/mesh'
import { motion } from '../motion'
import { add, basis, cross, turn, unit, type Curves } from './curves'
import { MATERIAL, type MeshBuilder } from './mesh'

type Style = { tile: number; bend: number; twist: number; phase: number; tint: number }
type Blade = { across: Vector; along: Vector; normal: Vector; size: number; style: Style; isLeaf?: boolean }

const { PI, cos, sin, abs, max, sqrt, floor, sign, imul } = Math
const SEED = 231
const UINT32 = 4_294_967_296
// Соседние части цветка повёрнуты почти на золотой угол
export const GOLDEN_ANGLE = 2.4
const PETAL_TINTS = [0xffc6cf, 0xffeef3, 0xffd5ec]
export const FACING: Vector = [sin(motion.flowerYaw), 0, cos(motion.flowerYaw)]

function createRandom() {
  let seed = SEED
  return () => {
    seed = (imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return seed / UINT32
  }
}

export function createFlowers(grid: MeshBuilder['grid'], { tube, oval }: Curves) {
  const random = createRandom()
  const between = (low: number, high: number) => low + (high - low) * random()
  const noise = () => between(-1, 1)

  // Лепесток или лист: изгиб поперёк средней жилки и завиток вдоль
  function blade(origin: Vector, { across, along, normal, size, style, isLeaf = false }: Blade) {
    const { tile, bend, twist, phase, tint } = style
    const width = size * (isLeaf ? 1.17 : 0.97 + 0.08 * sin(phase))
    const steps = size > 3 && !isLeaf ? 14 : 7
    grid(steps, steps, tint, isLeaf ? MATERIAL.leaf : MATERIAL.petal, (u, v) => {
      const x = u - 0.5
      const y = v - (isLeaf ? 0.018 : 0.061)
      const wave = 16 * x + phase + 1.85 * y
      const curl = isLeaf ? -0.23 * y * y - 0.28 * abs(x) : 0.113 * sin(PI * y) + bend * y * y + 0.81 * x * x
      const height = curl + twist * x * y + 0.036 * sin(wave) * y * y
      const dx = (isLeaf ? -0.28 * sign(x) : 1.62 * x) + twist * y + 0.576 * cos(wave) * y * y
      const dy = (isLeaf ? -0.46 * y : 0.113 * PI * cos(PI * y) + 2 * bend * y) + twist * x + 0.072 * y * sin(wave) + 0.0666 * y * y * cos(wave)
      return [
        add(add(add(origin, across, width * x), along, size * y), normal, size * height),
        unit(add(add(normal, across, (-dx * size) / width), along, -dy)),
        (tile + u) * 0.5,
        (Number(isLeaf) + 1 - v) * 0.5,
      ]
    })
  }

  function twig(from: Vector, to: Vector, radius: number, lift = 0.28) {
    tube(
      (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + lift * sin(PI * t), from[2] + (to[2] - from[2]) * t],
      (t) => max(0.057, radius * (1 - 0.38 * t)),
      { rgb: 0x865039, material: MATERIAL.wood, steps: 5, sides: 5 },
    )
  }

  function foliage(point: Vector, axis: Vector, size: number) {
    const across = unit(cross(axis, unit([noise() * 0.5, 0.76, 0.42 + noise() * 0.31])))
    const base = add(point, axis, 0.136 * size)
    twig(point, base, 0.077, 0.05)
    blade(base, {
      across, along: axis, normal: cross(across, axis), size, isLeaf: true,
      style: { tile: random() > 0.52 ? 0 : 1, bend: 0, twist: noise() * 0.48, phase: noise() * PI, tint: 0xd1d2b0 },
    })
  }

  function calyx(point: Vector, normal: Vector, size: number, isClosed: boolean) {
    const [right, vertical] = basis(normal)
    const length = isClosed ? 0.31 : 0.205
    const radius = isClosed ? 0.179 : 0.139
    const throat = isClosed ? 0.03 : 0.145
    grid(20, 3, 0x8e5144, MATERIAL.bud, (u, v) => {
      const spoke = turn(right, vertical, u * 2 * PI)
      const lobe = max(0, cos(u * 10 * PI))
      const reach = radius * sqrt(v) + 0.114 * lobe * v * v
      const depth = -length + v * (length + throat * lobe)
      return [add(add(point, normal, size * depth), spoke, size * reach), unit(add(spoke, normal, v - 1))]
    })
  }

  function closedBud(point: Vector, normal: Vector, size: number, rgb: number) {
    const [right, vertical] = basis(normal)
    calyx(point, normal, size, true)
    grid(16, 8, rgb, MATERIAL.bud, (u, v) => {
      const side = turn(right, vertical, 2 * PI * u + 0.55 * v)
      const angle = PI * (v - 0.5)
      const fold = 0.96 + 0.049 * sin(10 * PI * u)
      const reach = 0.214 * fold * cos(angle) * (1.25 - 0.56 * v)
      return [
        add(add(point, normal, 0.34 * size * sin(angle)), side, reach * size),
        unit(add([side[0] * cos(angle), side[1] * cos(angle), side[2] * cos(angle)], normal, 0.68 * sin(angle))),
      ]
    })
  }

  function stamens(point: Vector, normal: Vector, size: number, opening: number, count: number) {
    const [right, vertical] = basis(normal)
    for (let j = 0; j < count; j++) {
      const axis = turn(right, vertical, j * GOLDEN_ANGLE + 0.25 * sin(j))
      const height = size * between(0.149, 0.327)
      const spread = size * between(0.095, 0.295) * (1 - 0.61 * opening)
      const path = (t: number) => add(add(point, normal, 0.051 * size + t * height), axis, 0.017 * size + spread * t * (1.42 - 0.42 * t))
      tube(path, (t) => (0.0066 - 0.0025 * t) * size, { rgb: 0xffd1b3, material: MATERIAL.filament, steps: 3, sides: 4 })
      oval(path(1), unit(add(normal, axis, 1.8)), { width: 0.012 * size, height: 0.024 * size, rgb: j % 3 ? 0xf3b24d : 0xc36d28, material: MATERIAL.pollen, steps: 5 })
    }
  }

  // Пестики видны только у цветка крупным планом
  function pistils(point: Vector, normal: Vector, size: number) {
    const [right, vertical] = basis(normal)
    for (let j = 0; j < 11; j++) {
      const axis = turn(right, vertical, j * GOLDEN_ANGLE)
      const tip = add(add(point, normal, size * (0.148 + 0.05 * sin(j))), axis, size * 0.056)
      tube((t) => add(point, add(tip, point, -1), t), () => 0.017, { rgb: 0xffc690, material: MATERIAL.filament, steps: 2, sides: 4 })
      oval(tip, axis, { width: 0.042, height: 0.074, rgb: 0xe7a128, material: MATERIAL.pollen })
    }
  }

  function flower(point: Vector, normal: Vector, size: number, isHero = false) {
    const [right, vertical] = basis(normal)
    const rotation = isHero ? 0 : PI * noise()
    const isSaturated = random() < 0.23
    const tint = isSaturated ? 0xffb5c6 : PETAL_TINTS[floor(random() * 3)]!
    const opening = isHero ? 0 : motion.ease(sin(point[0] * 4.7 - point[2] * 9.5), 0.15, 0.99)
    calyx(point, normal, size, false)
    // Пятый лепесток крупного цветка — тот, что падает на стол
    for (let j = isHero ? 1 : 0; j < 5; j++) {
      const theta = rotation + (j * 2 * PI) / 5 + noise() * 0.134
      const ray = turn(right, vertical, theta - PI / 2)
      const angle = opening * 1.03 + 0.096 * cos(theta * 3.2)
      blade(point, {
        across: turn(right, vertical, theta), along: turn(ray, normal, angle), normal: turn(normal, ray, -angle),
        size: size * between(0.81, 1.087) * (1 - 0.16 * opening),
        style: {
          tile: isSaturated || random() < 0.18 ? 1 : 0,
          bend: between(-0.17, 0.51) + 0.068 * opening, twist: between(-0.31, 0.49), phase: PI * noise(), tint,
        },
      })
    }
    oval(add(point, normal, 0.058 * size), normal, { width: 0.076 * size, height: 0.051 * size, rgb: 0xab3734, material: MATERIAL.pollen, steps: 10 })
    if (isHero) pistils(point, normal, size)
    stamens(point, normal, size, opening, isHero ? 25 : size > 2.6 ? 14 : 8)
  }

  // Пучок цветов и бутонов с двумя листьями
  function spray(point: Vector, count: number, size: number) {
    const phase = random() * PI * 2
    for (let j = 0; j < count; j++) {
      const angle = j * GOLDEN_ANGLE + phase
      const axis = unit([sin(angle), between(-1.3, 0.92), cos(angle)])
      const tip = add(point, axis, size * between(0.84, 1.49))
      const face = unit(add(axis, FACING, between(0.15, 1.1)))
      twig(point, tip, 0.049 * size)
      if (random() < 0.33) closedBud(tip, face, size, random() < 0.6 ? 0xd33862 : 0xff83a4)
      else flower(tip, face, size * between(0.68, 1.13))
    }
    for (let j = 0; j < 2; j++) {
      const angle = phase + 3.14 * j + 0.83
      foliage(point, unit([sin(angle), noise() * 0.65, cos(angle)]), size * between(1.05, 2.05))
    }
  }

  return { random, between, noise, blade, twig, foliage, closedBud, flower, spray }
}

export type Flowers = ReturnType<typeof createFlowers>

export function buildPetal({ blade }: Flowers) {
  blade([0, 0, 0], {
    across: [1, 0, 0], along: [0, -1, 0], normal: [0, 0, 1], size: 3.71,
    style: { tile: 1, bend: 0.155, twist: 0.2, phase: 1.4, tint: 0xffcfda },
  })
}
