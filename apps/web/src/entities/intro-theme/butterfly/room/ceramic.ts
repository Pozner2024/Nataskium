import { TAU, type Vector } from '../math'
import { MATERIAL, type Mesh } from './mesh'

type Profile = readonly (readonly [radius: number, height: number])[]

const { cos, max, min, sin } = Math

// Тело вращения: в uv записаны угол и наклон стенки, по ним шейдер строит гладкую нормаль
export function addCeramic({ quad }: Pick<Mesh, 'quad'>, x: number, z: number, profile: Profile, color: number, material: number = MATERIAL.ceramic, count = 52) {
  const ring = (i: number, a: number): Vector => {
    const [r, y] = profile[i]!
    return [x + r * cos(a), y, z + r * sin(a)]
  }
  const slope = (i: number) => {
    const [x0, y0] = profile[max(i - 1, 0)]!
    const [x1, y1] = profile[min(i + 1, profile.length - 1)]!
    return Math.atan2(x0 - x1, y1 - y0)
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const s = slope(i)
    const d = slope(i + 1) - s
    for (let j = 0; j < count; j++) {
      const a = (TAU * j) / count
      const b = (TAU * (j + 1)) / count
      quad(ring(i, a), ring(i, b), ring(i + 1, b), ring(i + 1, a), color, material, 1 / count, d, j / count, s)
    }
  }
}
