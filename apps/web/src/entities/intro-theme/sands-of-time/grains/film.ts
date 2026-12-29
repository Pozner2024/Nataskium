// Кадр камеры с постройкой: какие точки видны и какого они цвета
import { HALF_WIDTH, type View } from './camera'
import { createDepthMap, rasterize } from './raster'
import type { Solid } from './shapes'
import type { Grid } from './terrain'

export type FilmSize = { width: number; height: number }
export type Shot = { count: number; positions: Float32Array; colors: Uint8Array }
// Снимок света из light-*.webp, строки сверху вниз, четыре байта на пиксель
export type Photo = FilmSize & { data: Uint8ClampedArray }
type Capture = { count: number; positions: Float32Array; pixels: Uint32Array; triangles: Uint32Array }

// Видимые камере точки постройки; строки кадра считаются снизу вверх
export function capture(solid: Solid, ground: Grid, view: View, { width, height }: FilmSize): Capture {
  const film = createDepthMap(width, height)
  const focal = width / (2 * HALF_WIDTH)
  const { eye, right, up, back } = view
  const project = (points: Float32Array) => {
    const screen = new Float32Array(points.length)
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i]! - eye[0], y = points[i + 1]! - eye[1], z = points[i + 2]! - eye[2]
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

  let count = 0
  for (let k = 0; k < film.triangle.length; k++) if (film.triangle[k]! >= 0) count++
  const positions = new Float32Array(count * 3)
  const pixels = new Uint32Array(count)
  const triangles = new Uint32Array(count)
  let index = 0
  for (let k = 0; k < film.triangle.length; k++) {
    const triangle = film.triangle[k]!
    if (triangle < 0) continue
    const distance = 1 / film.depth[k]!
    const u = (((k % width) + 0.5 - width / 2) / focal) * distance
    const v = ((Math.floor(k / width) + 0.5 - height / 2) / focal) * distance
    positions[index * 3] = eye[0] + right[0] * u + up[0] * v - back[0] * distance
    positions[index * 3 + 1] = eye[1] + right[1] * u + up[1] * v - back[1] * distance
    positions[index * 3 + 2] = eye[2] + right[2] * u + up[2] * v - back[2] * distance
    pixels[index] = k
    triangles[index] = triangle
    index++
  }
  return { count, positions, pixels, triangles }
}

// Точки считает устройство, их цвет берётся из готового снимка: расчёт света на телефоне занимал десятки секунд
export function develop(solid: Solid, ground: Grid, view: View, size: FilmSize, photo: Photo): Shot {
  const { count, positions, pixels } = capture(solid, ground, view, size)
  const colors = new Uint8Array(count * 3)
  for (let i = 0; i < count; i++) {
    const column = Math.floor((((pixels[i]! % size.width) + 0.5) / size.width) * photo.width)
    const row = photo.height - 1 - Math.floor(((Math.floor(pixels[i]! / size.width) + 0.5) / size.height) * photo.height)
    const from = (row * photo.width + column) * 4
    colors[i * 3] = photo.data[from]!
    colors[i * 3 + 1] = photo.data[from + 1]!
    colors[i * 3 + 2] = photo.data[from + 2]!
  }
  return { count, positions, colors }
}
