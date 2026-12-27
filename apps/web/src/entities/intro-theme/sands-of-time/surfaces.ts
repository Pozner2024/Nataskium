// Поверхности исторических сооружений: из них песчинки получают место, нормаль и оттенок. Без WebGL и Vue
export type Vec3 = readonly [number, number, number]

// Что записывает поверхность: x y z, нормаль, оттенок (0 — в этом месте проём, песчинки нет)
export const SAMPLE_SIZE = 7
export type Surface = { area: number; sample: (u: number, v: number, out: Float32Array) => void }

type Shade = (along: number, up: number) => number
type SurfaceOptions = { shade?: Shade; density?: number }

const TAU = Math.PI * 2
const JOINT_TINT = 0.55

const length = ([x, y, z]: Vec3) => Math.hypot(x, y, z)
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const fract = (x: number) => x - Math.floor(x)

export function hash(a: number, b: number): number {
  return fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453)
}

// Кладка: ряды камней со сдвигом, тёмные швы, камни чуть разного тона
export function masonry(course: number, block: number): Shade {
  return (along, up) => {
    const row = Math.floor(up / course)
    const column = along / block + (row % 2) * 0.5
    if (fract(up / course) < 0.13 || fract(column) < 0.08) return JOINT_TINT
    return 0.88 + 0.22 * hash(row, Math.floor(column))
  }
}

// Параллелограмм; наружу смотрит edgeU × edgeV
export function quad(origin: Vec3, edgeU: Vec3, edgeV: Vec3, { shade, density = 1 }: SurfaceOptions = {}): Surface {
  const normal = cross(edgeU, edgeV)
  const size = length(normal) || 1
  const width = length(edgeU)
  const height = length(edgeV)
  return {
    area: size * density,
    sample(u, v, out) {
      for (let i = 0; i < 3; i++) {
        out[i] = origin[i]! + edgeU[i]! * u + edgeV[i]! * v
        out[i + 3] = normal[i]! / size
      }
      out[6] = shade ? shade(u * width, v * height) : 1
    },
  }
}

export function triangle(a: Vec3, b: Vec3, c: Vec3, options: SurfaceOptions = {}): Surface {
  const whole = quad(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]], options)
  return {
    area: whole.area / 2,
    sample: (u, v, out) => (u + v > 1 ? whole.sample(1 - u, 1 - v, out) : whole.sample(u, v, out)),
  }
}

// Прямоугольный блок: x и z — центр, y — низ
export function box(x: number, y: number, z: number, sizeX: number, sizeY: number, sizeZ: number, options: SurfaceOptions = {}): Surface[] {
  const [x0, x1, z0, z1] = [x - sizeX / 2, x + sizeX / 2, z - sizeZ / 2, z + sizeZ / 2]
  const up: Vec3 = [0, sizeY, 0]
  const flat = { density: options.density }
  return [
    quad([x0, y, z1], [sizeX, 0, 0], up, options),
    quad([x1, y, z0], [-sizeX, 0, 0], up, options),
    quad([x1, y, z1], [0, 0, -sizeZ], up, options),
    quad([x0, y, z0], [0, 0, sizeZ], up, options),
    quad([x0, y + sizeY, z1], [sizeX, 0, 0], [0, 0, -sizeZ], flat),
    quad([x0, y, z0], [sizeX, 0, 0], [0, 0, sizeZ], flat),
  ]
}

type LatheOptions = SurfaceOptions & { axis?: 'x' | 'y' | 'z'; from?: number; to?: number; flutes?: number }

// Тело вращения. Профиль — пары [радиус, высота] снизу вверх по наружной стороне
export function lathe(center: Vec3, profile: readonly (readonly [number, number])[], options: LatheOptions = {}): Surface[] {
  const { axis = 'y', from = 0, to = TAU, flutes = 0, shade, density = 1 } = options
  return profile.slice(1).map(([r1, h1], index) => {
    const [r0, h0] = profile[index]!
    const slant = Math.hypot(r1 - r0, h1 - h0) || 1
    const radial = (h1 - h0) / slant
    const axial = (r0 - r1) / slant
    return {
      area: ((r0 + r1) / 2) * (to - from) * slant * density,
      sample(u, v, out) {
        // Равномерно по площади: у конуса и круга к широкому краю песчинок больше
        const wide = r0 * r0 + (r1 * r1 - r0 * r0) * v
        const t = Math.abs(r1 - r0) < 1e-6 ? v : (Math.sqrt(wide) - r0) / (r1 - r0)
        const h = h0 + (h1 - h0) * t
        const angle = from + (to - from) * u
        let r = r0 + (r1 - r0) * t
        let facing = angle
        let tint = shade ? shade(angle * Math.max(r0, r1), h) : 1
        if (flutes) {
          // Каннелюры: вогнутые желобки, нормаль внутри желобка поворачивается к его середине
          const side = fract((angle / TAU) * flutes) - 0.5
          r *= 1 - 0.07 * Math.cos(side * Math.PI)
          facing = angle - side * 1.5
          tint *= 0.8 + 0.4 * Math.abs(side)
        }
        const [px, pz, nx, nz] = [r * Math.cos(angle), r * Math.sin(angle), radial * Math.cos(facing), radial * Math.sin(facing)]
        const place = axis === 'y' ? [px, h, pz, nx, axial, nz] : axis === 'x' ? [h, px, pz, axial, nx, nz] : [px, pz, h, nx, nz, axial]
        for (let i = 0; i < 3; i++) {
          out[i] = center[i]! + place[i]!
          out[i + 3] = place[i + 3]!
        }
        out[6] = tint
      },
    }
  })
}

// Поворот вокруг вертикали: положительный угол разворачивает правый край (+x) к зрителю (+z)
export function placed(surfaces: Surface[], { yaw = 0, scale = 1, x = 0, y = 0, z = 0 }): Surface[] {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return surfaces.map(({ area, sample }) => ({
    area: area * scale * scale,
    sample(u, v, out) {
      sample(u, v, out)
      const [px, py, pz, nx, , nz] = out as unknown as number[]
      out[0] = (px! * cos - pz! * sin) * scale + x
      out[1] = py! * scale + y
      out[2] = (px! * sin + pz! * cos) * scale + z
      out[3] = nx! * cos - nz! * sin
      out[5] = nx! * sin + nz! * cos
    },
  }))
}
