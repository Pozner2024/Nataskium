import { TAU, type Vector } from '../math'
import { MATERIAL, type Mesh } from './mesh'
import { OAK, STEEL } from './palette'

const { abs, cos, max, sin } = Math
const RUBBER = 0x5c5145
const SHELL_ROWS = [-1, -0.967, -0.89, -0.735, -0.4, 0, 0.4, 0.735, 0.89, 0.967, 1]
const SHELL_COLUMNS = 8
const TUBE_SIDES = 8

// Перед стула смотрит на парту, в сторону положительной z
export function addChair({ quad, orb }: Mesh, x: number, z: number, yaw: number, isBlue: boolean) {
  const ca = cos(yaw)
  const sa = sin(yaw)
  const local = (u: number, y: number, v: number): Vector => [x + ca * u - sa * v, y, z + sa * u + ca * v]
  const backZ = (u: number, y: number) => -0.213 + 0.65 * u * u - 0.14 * (y - 0.66)

  function tube(a: Vector, b: Vector, r: number, color: number) {
    const axis: Vector = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const normal: Vector = abs(axis[1]) > abs(axis[0]) ? [1, 0, 0] : [0, 1, 0]
    const perpendicular = ([l, m, n]: Vector, [p, q, t]: Vector): Vector => {
      const v: Vector = [m * t - n * q, n * p - l * t, l * q - m * p]
      const scale = r / Math.hypot(...v)
      return [v[0] * scale, v[1] * scale, v[2] * scale]
    }
    const u = perpendicular(axis, normal)
    const v = perpendicular(axis, u)
    const ring = (o: Vector, i: number) => {
      const angle = (TAU * i) / TUBE_SIDES
      const at = (k: 0 | 1 | 2) => o[k] + u[k] * cos(angle) + v[k] * sin(angle)
      return local(at(0), at(1), at(2))
    }
    for (let i = 0; i < TUBE_SIDES; i++) quad(ring(a, i), ring(a, i + 1), ring(b, i + 1), ring(b, i), color)
  }

  for (const side of [-1, 1]) {
    const u = side * 0.174
    for (const rear of [-1, 1]) {
      const end: Vector = [side * 0.204, 0.023, rear < 0 ? -0.239 : 0.201]
      tube([u, 0.434, rear * 0.159], end, 0.016, STEEL)
      tube(end, [end[0], 0.001, end[2]], 0.017, RUBBER)
    }
    tube([u, 0.429, 0.169], [u, 0.429, -0.225], 0.016, STEEL)
    tube([u, 0.429, -0.212], [u, 0.774, backZ(u, 0.774) - 0.014], 0.0145, STEEL)
    orb(...local(u, 0.765, backZ(u, 0.765) - 0.026), 0.012, 0.012, 0.012, 0xaa895b, MATERIAL.brass, 6)
  }
  for (const edge of [-1, 1]) tube([-0.174, 0.429, edge * 0.143], [0.174, 0.429, edge * 0.143], 0.014, STEEL)

  // Гнутая фанера: скруглённые углы и видимый торец
  function shell(isBack: boolean, width: number, height: number, roundness: number, thickness: number, color: number, material: number) {
    function point(i: number, j: number, side: number): Vector {
      const d = (SHELL_ROWS[j]! * height) / 2
      const edge = max(0, abs(d) - (height / 2 - roundness))
      const w = width / 2 - roundness + Math.sqrt(max(0, roundness ** 2 - edge ** 2))
      const u = ((i / SHELL_COLUMNS) * 2 - 1) * w
      const h = 0.812 + d
      return isBack
        ? local(u, h, backZ(u, h) + (side * thickness) / 2)
        : local(u, 0.453 + 0.19 * u * u - 0.015 * Math.pow(abs(d) / 0.216, 6) + (side * thickness) / 2, d)
    }
    const edgeColor = isBlue && isBack ? 0x486076 : 0xc79560
    for (let j = 0; j < SHELL_ROWS.length - 1; j++) {
      const row = SHELL_ROWS[j]!
      for (let i = 0; i < SHELL_COLUMNS; i++) {
        for (const side of [-1, 1]) {
          quad(point(i, j, side), point(i + 1, j, side), point(i + 1, j + 1, side), point(i, j + 1, side), color, material,
            width / SHELL_COLUMNS, ((SHELL_ROWS[j + 1]! - row) * height) / 2, (i * width) / SHELL_COLUMNS, ((row + 1) * height) / 2)
        }
      }
      for (const i of [0, SHELL_COLUMNS]) quad(point(i, j, -1), point(i, j, 1), point(i, j + 1, 1), point(i, j + 1, -1), edgeColor)
    }
    for (const j of [0, SHELL_ROWS.length - 1]) {
      for (let i = 0; i < SHELL_COLUMNS; i++) quad(point(i, j, -1), point(i, j, 1), point(i + 1, j, 1), point(i + 1, j, -1), edgeColor)
    }
  }
  shell(false, 0.484, 0.432, 0.055, 0.026, OAK, MATERIAL.wood)
  shell(true, 0.5, 0.317, 0.064, isBlue ? 0.038 : 0.026, isBlue ? 0x688394 : OAK, isBlue ? MATERIAL.cloth : MATERIAL.wood)
}
