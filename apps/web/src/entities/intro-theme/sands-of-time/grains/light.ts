// Свет сцены: низкое солнце, вечернее небо и отсвет песка. Считается один раз, пока открыт стартовый экран
import { HALF_WIDTH, type View } from './camera'
import { createNoise } from './noise'
import { createDepthMap, rasterize, type DepthMap } from './raster'
import type { Solid } from './shapes'
import type { Grid } from './terrain'
import { toDisplay } from './tone'

type Rgb = readonly [number, number, number]

const SUN = [-13, -3.3, 1.93] as const
// Яркости подобраны по кадрам Blender
const SUN_COLOR: Rgb = [9.47, 6.12, 3.65]
// Радиус солнечного диска в радианах: от него мягкость теней
const SUN_RADIUS = 0.0325
const SKY: Rgb = [0.184, 0.172, 0.236]
const GROUND_GLOW: Rgb = [0.232, 0.149, 0.018]
const WALL_GLOW: Rgb = [0.061, 0.026, 0.009]
const DARK: Rgb = [0.036, 0.012, 0.006]
const SANDSTONE = [
  { at: 0.22, color: [0.21, 0.105, 0.036] },
  { at: 0.47, color: [0.48, 0.266, 0.111] },
  { at: 0.72, color: [0.73, 0.49, 0.26] },
] as const
const BUMP = 0.3

const CENTER = [0, 4, 4] as const
const REACH = 16
const BIAS = 0.06
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

type Lamp = { direction: Rgb; right: Rgb; up: Rgb; map: DepthMap }

export type Shot = { count: number; positions: Float32Array; colors: Uint8Array }

function normalize([x, y, z]: Rgb): Rgb {
  const length = Math.hypot(x, y, z)
  return [x / length, y / length, z / length]
}

function lampFrame(direction: Rgb): Omit<Lamp, 'map'> {
  const right = normalize(Math.abs(direction[2]) > 0.99 ? [1, 0, 0] : [-direction[1], direction[0], 0])
  const up: Rgb = [
    direction[1] * right[2] - direction[2] * right[1],
    direction[2] * right[0] - direction[0] * right[2],
    direction[0] * right[1] - direction[1] * right[0],
  ]
  return { direction, right, up }
}

function castShadow(direction: Rgb, size: number, solid: Solid, ground: Grid): Lamp {
  const frame = lampFrame(normalize(direction))
  const map = createDepthMap(size, size)
  const scale = size / (2 * REACH)
  const project = (points: Float32Array) => {
    const screen = new Float32Array(points.length)
    const { right, up, direction: d } = frame
    for (let i = 0; i < points.length; i += 3) {
      const [x, y, z] = [points[i]! - CENTER[0], points[i + 1]! - CENTER[1], points[i + 2]! - CENTER[2]]
      screen[i] = (x * right[0] + y * right[1] + z * right[2] + REACH) * scale
      screen[i + 1] = (x * up[0] + y * up[1] + z * up[2] + REACH) * scale
      screen[i + 2] = x * d[0] + y * d[1] + z * d[2]
    }
    return screen
  }
  rasterize(map, project(solid.corners), null, 1)
  rasterize(map, project(ground.points), ground.indices, -ground.indices.length)
  return { ...frame, map }
}

// Что видно из точки в сторону лампы: 0 — свет, 1 — постройка, -1 — дюна
function blocker({ right, up, direction, map }: Lamp, x: number, y: number, z: number): number {
  const scale = map.width / (2 * REACH)
  const px = x - CENTER[0], py = y - CENTER[1], pz = z - CENTER[2]
  const i = Math.floor((px * right[0] + py * right[1] + pz * right[2] + REACH) * scale)
  const j = Math.floor((px * up[0] + py * up[1] + pz * up[2] + REACH) * scale)
  if (i < 0 || j < 0 || i >= map.width || j >= map.height) return 0
  const k = j * map.width + i
  if (map.depth[k]! <= px * direction[0] + py * direction[1] + pz * direction[2] + BIAS) return 0
  return map.triangle[k]! > 0 ? 1 : -1
}

function sunDirections(count: number): Rgb[] {
  const { direction, right, up } = lampFrame(normalize(SUN))
  return Array.from({ length: count }, (_, i): Rgb => {
    const radius = SUN_RADIUS * Math.sqrt((i + 0.5) / count)
    const [a, b] = [radius * Math.cos(i * GOLDEN), radius * Math.sin(i * GOLDEN)]
    return [direction[0] + right[0] * a + up[0] * b, direction[1] + right[1] * a + up[1] * b, direction[2] + right[2] * a + up[2] * b]
  })
}

function allDirections(count: number): Rgb[] {
  return Array.from({ length: count }, (_, i): Rgb => {
    const z = 1 - (2 * i + 1) / count
    const flat = Math.sqrt(1 - z * z)
    return [flat * Math.cos(i * GOLDEN), flat * Math.sin(i * GOLDEN), z]
  })
}

function sandstone(tone: number): Rgb {
  const [low, middle, high] = SANDSTONE
  if (tone <= low.at) return low.color
  if (tone >= high.at) return high.color
  const [from, to] = tone < middle.at ? [low, middle] : [middle, high]
  const part = (tone - from.at) / (to.at - from.at)
  const [a, b] = [from.color, to.color]
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part]
}

export type LightQuality = { width: number; height: number; sun: number; sky: number; sunMap: number; skyMap: number }

// Видимые камере точки постройки и их цвет на экране
export function photograph(solid: Solid, ground: Grid, view: View, quality: LightQuality): Shot {
  const { width, height } = quality
  const film = createDepthMap(width, height)
  const focal = width / (2 * HALF_WIDTH)
  const { eye, right, up, back } = view
  const project = (points: Float32Array) => {
    const screen = new Float32Array(points.length)
    for (let i = 0; i < points.length; i += 3) {
      const [x, y, z] = [points[i]! - eye[0], points[i + 1]! - eye[1], points[i + 2]! - eye[2]]
      const distance = -(x * back[0] + y * back[1] + z * back[2])
      const inverse = distance > 0.3 ? 1 / distance : NaN
      screen[i] = width / 2 + (x * right[0] + y * right[1] + z * right[2]) * inverse * focal
      screen[i + 1] = height / 2 + (x * up[0] + y * up[1] + z * up[2]) * inverse * focal
      screen[i + 2] = inverse
    }
    return screen
  }
  rasterize(film, project(solid.corners), null)
  rasterize(film, project(ground.points), ground.indices, -ground.indices.length)

  const suns = sunDirections(quality.sun).map((d) => castShadow(d, quality.sunMap, solid, ground))
  const skies = allDirections(quality.sky).map((d) => castShadow(d, quality.skyMap, solid, ground))
  const noise = createNoise()

  let count = 0
  for (const triangle of film.triangle) if (triangle >= 0) count++
  const positions = new Float32Array(count * 3)
  const colors = new Uint8Array(count * 3)
  const { corners, dark } = solid
  const share = 4 / skies.length
  let index = 0
  // Без массивов и деструктуризации внутри: цикл проходит сотни тысяч точек
  for (let k = 0; k < film.triangle.length; k++) {
    const triangle = film.triangle[k]!
    if (triangle < 0) continue
    const distance = 1 / film.depth[k]!
    const u = (((k % width) + 0.5 - width / 2) / focal) * distance
    const v = ((Math.floor(k / width) + 0.5 - height / 2) / focal) * distance
    const x = eye[0] + right[0] * u + up[0] * v - back[0] * distance
    const y = eye[1] + right[1] * u + up[1] * v - back[1] * distance
    const z = eye[2] + right[2] * u + up[2] * v - back[2] * distance

    const c = triangle * 9
    const ax = corners[c + 3]! - corners[c]!, ay = corners[c + 4]! - corners[c + 1]!, az = corners[c + 5]! - corners[c + 2]!
    const bx = corners[c + 6]! - corners[c]!, by = corners[c + 7]! - corners[c + 1]!, bz = corners[c + 8]! - corners[c + 2]!
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
    const side = (nx * (eye[0] - x) + ny * (eye[1] - y) + nz * (eye[2] - z) < 0 ? -1 : 1) / Math.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= side
    ny *= side
    nz *= side

    const albedo = dark[triangle] ? DARK : sandstone(noise(x * 28, y * 28, z * 28, 2) + (noise(x * 2.7, y * 2.7, z * 2.7, 3) - 0.5) * 0.49)
    // Шероховатость камня: наклон поверхности от разности шума вдоль осей
    const bump = noise(x * 28, y * 28, z * 28, 0)
    let mx = nx - (noise(x * 28 + 0.5, y * 28, z * 28, 0) - bump) * BUMP
    let my = ny - (noise(x * 28, y * 28 + 0.5, z * 28, 0) - bump) * BUMP
    let mz = nz - (noise(x * 28, y * 28, z * 28 + 0.5, 0) - bump) * BUMP
    const length = Math.sqrt(mx * mx + my * my + mz * mz)
    mx /= length
    my /= length
    mz /= length

    const ox = x + nx * 0.03, oy = y + ny * 0.03, oz = z + nz * 0.03
    let sunlight = 0
    for (let i = 0; i < suns.length; i++) {
      const lamp = suns[i]!
      const facing = mx * lamp.direction[0] + my * lamp.direction[1] + mz * lamp.direction[2]
      if (facing > 0 && blocker(lamp, ox, oy, oz) === 0) sunlight += facing
    }
    sunlight /= suns.length * Math.PI

    let red = sunlight * SUN_COLOR[0], green = sunlight * SUN_COLOR[1], blue = sunlight * SUN_COLOR[2]
    for (let i = 0; i < skies.length; i++) {
      const lamp = skies[i]!
      const facing = (mx * lamp.direction[0] + my * lamp.direction[1] + mz * lamp.direction[2]) * share
      if (facing <= 0) continue
      const hit = blocker(lamp, ox, oy, oz)
      const glow = hit > 0 ? WALL_GLOW : hit < 0 || lamp.direction[2] < -0.12 ? GROUND_GLOW : SKY
      red += facing * glow[0]
      green += facing * glow[1]
      blue += facing * glow[2]
    }
    const at = index * 3
    positions[at] = x
    positions[at + 1] = y
    positions[at + 2] = z
    toDisplay(albedo[0] * red, albedo[1] * green, albedo[2] * blue, colors, at)
    index++
  }
  return { count, positions, colors }
}
