// Сборка сетки класса: девять чисел на вершину — точка, цвет и uv с номером материала
import { TAU, type Vector } from '../math'

// start и end — диапазон в indices
export type Group = { start: number; end: number; lo: number[]; hi: number[]; kind: string }
export type Room = { vertices: Float32Array<ArrayBuffer>; indices: Uint32Array<ArrayBuffer>; groups: Group[] }

// Номера читает шейдер (shaders.ts): менять только вместе с ним
export const MATERIAL = {
  paint: 0,
  wood: 1,
  parquet: 2,
  whiteboard: 3,
  city: 4,
  lamp: 6,
  drawingPaper: 7,
  poster: 8,
  spine: 9,
  cloth: 10,
  pageEdge: 12,
  cover: 13,
  brass: 14,
  ceramic: 16,
  bark: 17,
  leaf: 18,
  glass: 19,
  lilac: 20,
  tabletop: 21,
  metal: 22,
  crosswiseWood: 23,
  botanicalPrint: 24,
  stone: 25,
  spread: 26,
  gridPaper: 27,
  plainSpine: 28,
  clock: 29,
  linedPaper: 30,
  chestnutLeaf: 31,
  lilacLeaf: 32,
  lilacBud: 33,
} as const

const STRIDE = 9
// С запасом: в классе 181 тысяча разных вершин и 429 тысяч индексов
const INITIAL_VERTICES = 1 << 18
const INITIAL_INDICES = 1 << 19
// Степень двойки и вдвое больше вершин, чем помещается: свободная ячейка находится быстро
const SLOTS_PER_VERTEX = 2
const ORB_ROWS = 8
const { PI, cos, sin, min, max } = Math

export const tint = (hex: number): Vector => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]

export function createMesh() {
  let data = new Float32Array(INITIAL_VERTICES * STRIDE)
  let bits = new Uint32Array(data.buffer)
  let count = 0
  let indices = new Uint32Array(INITIAL_INDICES)
  let length = 0
  // Номер вершины плюс один; ноль — ячейка свободна
  let slots = new Uint32Array(INITIAL_VERTICES * SLOTS_PER_VERTEX)
  let groupStart = 0
  let lo = [Infinity, Infinity, Infinity]
  let hi = [-Infinity, -Infinity, -Infinity]
  const groups: Group[] = []

  // Ячейка вершины, записанной по номеру index: занятая — такая вершина уже есть, свободная — новая
  function findSlot(index: number): number {
    const at = index * STRIDE
    let hash = 0
    for (let i = 0; i < STRIDE; i++) hash = Math.imul(hash ^ bits[at + i]!, 0x9e3779b1) ^ (hash >>> 15)
    let slot = (hash ^ (hash >>> 16)) & (slots.length - 1)
    while (slots[slot]) {
      const other = (slots[slot]! - 1) * STRIDE
      let i = 0
      while (i < STRIDE && bits[at + i] === bits[other + i]) i++
      if (i === STRIDE) return slot
      slot = (slot + 1) & (slots.length - 1)
    }
    return slot
  }

  function growVertices() {
    const larger = new Float32Array(data.length * 2)
    larger.set(data)
    data = larger
    bits = new Uint32Array(data.buffer)
    slots = new Uint32Array(slots.length * 2)
    for (let index = 0; index < count; index++) slots[findSlot(index)] = index + 1
  }

  function growIndices() {
    const larger = new Uint32Array(indices.length * 2)
    larger.set(indices)
    indices = larger
  }

  // Соседние треугольники делят вершины: видеокарта считает каждую один раз
  function addVertex(point: Vector, color: Vector, u: number, v: number, material: number): number {
    if ((count + 1) * STRIDE > data.length) growVertices()
    const at = count * STRIDE
    for (let i = 0; i < 3; i++) {
      data[at + i] = point[i]!
      data[at + 3 + i] = color[i]!
    }
    data[at + 6] = u
    data[at + 7] = v
    data[at + 8] = material
    const slot = findSlot(count)
    if (!slots[slot]) slots[slot] = ++count
    for (let i = 0; i < 3; i++) {
      lo[i] = min(lo[i]!, point[i]!)
      hi[i] = max(hi[i]!, point[i]!)
    }
    return slots[slot]! - 1
  }

  function addTriangle(a: number, b: number, c: number) {
    if (length + 3 > indices.length) growIndices()
    indices[length++] = a
    indices[length++] = b
    indices[length++] = c
  }

  // Группа — кусок сетки, который целиком пропускается, если не попал в кадр
  function finishGroup(kind = 'solid') {
    const end = length
    if (groupStart === end) return
    groups.push({ start: groupStart, end, lo, hi, kind })
    groupStart = end
    lo = [Infinity, Infinity, Infinity]
    hi = [-Infinity, -Infinity, -Infinity]
  }

  function triangle(a: Vector, b: Vector, c: Vector, hex: number, material: number) {
    const color = tint(hex)
    addTriangle(addVertex(a, color, 0, 0, material), addVertex(b, color, 1, 0, material), addVertex(c, color, 0, 1, material))
  }

  function quad(a: Vector, b: Vector, c: Vector, d: Vector, hex: number, material: number = MATERIAL.paint, w = 1, l = 1, u = 0, v = 0) {
    const color = tint(hex)
    const first = addVertex(a, color, u, v, material)
    const second = addVertex(b, color, u + w, v, material)
    const third = addVertex(c, color, u + w, v + l, material)
    addTriangle(first, second, third)
    addTriangle(first, third, addVertex(d, color, u, v + l, material))
  }

  function box(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, material: number = MATERIAL.paint, yaw = 0) {
    const corner = (i: number, j: number, k: number): Vector => [
      x + (i * w * cos(yaw) - k * d * sin(yaw)) * 0.5,
      y + j * h * 0.5,
      z + (k * d * cos(yaw) + i * w * sin(yaw)) * 0.5,
    ]
    for (const s of [-1, 1]) {
      quad(corner(-1, s, -1), corner(1, s, -1), corner(1, s, 1), corner(-1, s, 1), hex, material, w, d)
      quad(corner(-1, -1, s), corner(1, -1, s), corner(1, 1, s), corner(-1, 1, s), hex, material, w, h)
      quad(corner(s, -1, -1), corner(s, -1, 1), corner(s, 1, 1), corner(s, 1, -1), hex, material, d, h)
    }
  }

  function orb(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, material: number = MATERIAL.paint, count = 12) {
    const point = (i: number, j: number): Vector => {
      const a = (TAU * i) / count
      const b = PI * (j / ORB_ROWS - 0.5)
      return [x + w * cos(a) * cos(b), y + h * sin(b), z + d * sin(a) * cos(b)]
    }
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < ORB_ROWS; j++) quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), hex, material)
    }
  }

  // Копии точной длины: буферы целиком передаются странице из воркера
  const finish = (): Room => ({ vertices: data.slice(0, count * STRIDE), indices: indices.slice(0, length), groups })

  return { addVertex, addTriangle, finishGroup, triangle, quad, box, orb, finish }
}

export type Mesh = ReturnType<typeof createMesh>
