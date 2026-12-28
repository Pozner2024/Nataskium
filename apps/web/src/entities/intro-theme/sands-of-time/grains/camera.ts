// Камера оператора из сцены Blender: объектив 32 мм при кадре 36 мм
export type Vector = readonly [number, number, number]
export type View = { eye: Vector; right: Vector; up: Vector; back: Vector }

// Половина ширины кадра на единице расстояния
export const HALF_WIDTH = 18 / 32

export function lookAt(eye: Vector, target: Vector): View {
  const away = [eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]] as const
  const length = Math.hypot(...away)
  const back = [away[0] / length, away[1] / length, away[2] / length] as const
  const flat = Math.hypot(back[0], back[1])
  const right = [-back[1] / flat, back[0] / flat, 0] as const
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]] as const
  return { eye, right, up, back }
}

const START = { eye: [13, -23, 2.05], target: [0, 3, 4.45] } as const
const END = { eye: [11.9, -21.2, 2.19], target: [0.95, 3, 4.46] } as const

// Наезд между крайними положениями: 0 — начало, 1 — конец
export function cameraAt(part: number): View {
  const mix = (a: Vector, b: Vector): Vector => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part]
  return lookAt(mix(START.eye, END.eye), mix(START.target, END.target))
}
