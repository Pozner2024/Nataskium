// Рельеф ближних дюн — та же формула, по которой построена сцена в Blender
const GRID = { left: -17, near: -23, width: 44, depth: 39 }

const { sin, cos, exp, PI, min, max } = Math

export function groundHeight(x: number, y: number): number {
  const a = x * 0.84 + y * 0.54
  const d = y * 0.84 - x * 0.54
  const patch = 0.43 + 0.23 * sin(0.86 * a + 0.54 * d) + 0.18 * cos(1.24 * d - 0.3 * a) + 0.14 * sin(2.15 * a - 0.91 * d)
  const phase = 29 * d + 3.1 * sin(0.75 * a + 0.45 * d) + 1.8 * sin(1.6 * d - 0.52 * a) + 0.48 * cos(3.1 * a + 2.6 * d)
  const ripple = 0.0058 * max(0, patch) * sin(phase) + 0.0012 * sin(17 * d + 4 * sin(1.3 * a + 0.42 * d))
  let base = 0.09 + 0.14 * sin(0.62 * a + 0.22 * d) + 0.085 * sin(1.03 * d - 0.32 * a) + 0.045 * sin(1.7 * a + 0.51 * d)
  const drift = 1.18 * exp(-((y + 1 + 0.39 * sin(x)) ** 2) / 2.8) * (1 - exp(-0.18 * (x + 1) ** 2))
  if (d < -4) base += (0.5 - 0.5 * cos(PI * min(1, (-4 - d) / 3))) * (0.56 * sin(d * 0.86 + 0.81 * a + sin(0.37 * a)) + 0.3)
  return base * 0.76 + drift + ripple + 0.88 * exp(-0.094 * (x + 6) ** 2 - 0.48 * (y + 2) ** 2)
}

export function farHeight(x: number, y: number): number {
  return -1.7 + 1.45 * sin(0.047 * x + 0.26 * y + sin(0.07 * x)) + 0.56 * sin(0.33 * y - 0.17 * x) + 0.94 * sin(0.13 * x - 0.07 * y)
}

export type Grid = { points: Float32Array; indices: Uint32Array }

function grid(columns: number, rows: number, at: (u: number, v: number) => readonly [number, number, number]): Grid {
  const points = new Float32Array((columns + 1) * (rows + 1) * 3)
  const indices = new Uint32Array(columns * rows * 6)
  let i = 0
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const k = row * (columns + 1) + column
      points.set(at(column / columns, row / rows), k * 3)
      if (row === rows || column === columns) continue
      indices.set([k, k + 1, k + columns + 2, k, k + columns + 2, k + columns + 1], i)
      i += 6
    }
  }
  return { points, indices }
}

// Сетка ближних дюн, за которыми прячется основание построек
export const GROUND = { columns: 220, rows: 200 }

export function nearDunes(columns: number, rows: number): Grid {
  return grid(columns, rows, (u, v) => {
    const [x, y] = [u * GRID.width + GRID.left, v * GRID.depth + GRID.near]
    return [x, y, groundHeight(x, y)]
  })
}

export function farDunes(columns: number, rows: number): Grid {
  return grid(columns, rows, (u, v) => {
    const [x, y] = [u * 230 - 135, v * 133 - 30]
    return [x, y, farHeight(x, y)]
  })
}
