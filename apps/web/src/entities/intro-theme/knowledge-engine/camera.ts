import { DURATION, IRIS, smooth } from './motion'

type Shot = [time: number, x: number, y: number, z: number, targetX: number, targetY: number, targetZ: number, roll: number, lens: number, blur: number]

// Ось Z перпендикулярна циферблату. Между стрелками и верхним мостом
// остаётся окно справа от центральной оси. Под мостом камера идёт ниже 2,1.
const path: Shot[] = [
  [0, 9.84, -15.27, 40.2, 0, 0, 2.2, 0.41, 0.394, 0.42],
  [1.32, 5.32, -11.4, 33.6, 0.08, -0.5, 1.65, 0.34, 0.384, 0.46],
  [1.9, 2.88, -8.05, 21.3, 0.9, -1.32, 0.6, 0.24, 0.378, 0.52],
  [2.54, 1.68, -5.42, 8.35, 1.97, -1.91, 0.19, 0.13, 0.411, 0.58],
  [3, 1.46, -4.13, 3.74, 2.23, -1.66, 0.25, 0.046, 0.489, 0.64],
  [3.65, 1.89, -2.91, 1.95, 2.28, -1.45, 0.32, -0.05, 0.574, 0.71],
  [4.1, 2.47, -1.62, 1.22, 2.89, 0.14, 0.18, -0.095, 0.62, 0.69],
  [4.48, 3.08, -0.27, 1.56, 4.3, 1.47, 0.48, -0.12, 0.68, 0.66],
  [4.98, 3.83, 0.96, 2.35, 5.42, 1.95, 0.77, -0.17, 0.715, 0.49],
  [5.4, 4.1, 2.02, 2.87, 5.32, 2.19, 0.87, -0.14, 0.706, 0.49],
  [5.82, 3.79, 3.21, 3.02, 4.13, 3.49, 0.46, -0.11, 0.676, 0.49],
  [6.32, 2.82, 4.61, 2.92, 2.46, 5.11, 0.22, -0.074, 0.55, 0.42],
  [6.91, IRIS.x, IRIS.y, 2.31, IRIS.x, IRIS.y, IRIS.z, 0, 0.498, 0.12],
  [7.28, IRIS.x, IRIS.y, 1.88, IRIS.x, IRIS.y, IRIS.z, 0, 0.48, 0.04],
  [DURATION, IRIS.x, IRIS.y, 1.12, IRIS.x, IRIS.y, IRIS.z, 0, 0.478, 0],
]

// Кубическая интерполяция с монотонными касательными не выносит объектив за границы коридора.
function slope(i: number, axis: number) {
  const a = path[i - 1]
  const b = path[i]!
  const c = path[i + 1]
  if (!a || !c) return 0
  const left = (b[axis]! - a[axis]!) / (b[0] - a[0])
  const right = (c[axis]! - b[axis]!) / (c[0] - b[0])
  return left * right <= 0 ? 0 : 2 * left * right / (left + right)
}

export function camera(seconds: number, aspect: number) {
  const t = Math.max(0, Math.min(DURATION, seconds))
  const index = Math.max(1, path.findIndex(row => row[0] >= t))
  const a = path[index - 1]!
  const b = path[index]!
  const dt = b[0] - a[0]
  const u = (t - a[0]) / dt
  function at(axis: number) {
    const tangent = (1 - u) * slope(index - 1, axis) - u * slope(index, axis)
    return a[axis]! + (b[axis]! - a[axis]!) * u * u * (3 - 2 * u) + u * (1 - u) * dt * tangent
  }

  const wide = smooth(0.65, 1.65, aspect)
  const inside = smooth(2.3, 3.7, t) * (1 - smooth(5.9, 6.9, t))
  const roll = at(7) + wide * (0.13 - 0.18 * inside) * (1 - smooth(5.7, 6.9, t))
  const x = at(1)
  const y = at(2)
  const z = at(3)
  const dx = at(4) - x
  const dy = at(5) - y
  const dz = at(6) - z
  const focus = Math.hypot(dx, dy, dz)
  const lens = at(8) * (1 + 0.06 * wide * inside)
  // Когда лепестки уходят, отверстие перекрывает даже углы вытянутого экрана.
  const fit = Math.min(1, 2.4 / Math.hypot(aspect, 1 / aspect))
  const scale = lens * (1 + (fit - 1) * smooth(6.52, DURATION, t))
  return {
    x, y, z, focus, roll, blur: at(9),
    fx: dx / focus, fy: dy / focus, fz: dz / focus,
    halfWidth: scale * Math.max(aspect, 1),
    halfHeight: scale * Math.max(1 / aspect, 1),
  }
}
