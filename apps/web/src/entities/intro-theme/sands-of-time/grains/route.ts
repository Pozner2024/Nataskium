// Очередь полёта: какая песчинка прежней постройки куда ляжет в следующей
import type { Shot } from './film'

export const GRAIN_STRIDE = 28
// Координаты упакованы в 16 бит, случайные отклонения — в 8
export const POSITION_RANGE = 20
export const SPREAD_RANGE = 4
export const TIME_RANGE = 64

const BANDS = 29

export function createRandom(seed: number) {
  let state = seed >>> 0
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform())
  return { uniform, normal }
}

type Random = ReturnType<typeof createRandom>

function sortedIndices(keys: Float32Array, from = 0, to = keys.length, source?: Uint32Array): Uint32Array {
  // Ключ и номер в одном числе: сортировка типизированного массива быстрее сортировки с функцией сравнения
  let [low, high] = [Infinity, -Infinity]
  for (let i = from; i < to; i++) {
    const key = keys[source ? source[i]! : i]!
    if (key < low) low = key
    if (key > high) high = key
  }
  const size = keys.length
  const scale = (2 ** 24 - 1) / (high - low || 1)
  const packed = new Float64Array(to - from)
  for (let i = from; i < to; i++) {
    const index = source ? source[i]! : i
    packed[i - from] = Math.floor((keys[index]! - low) * scale) * size + index
  }
  packed.sort()
  return Uint32Array.from(packed, (value) => value % size)
}

// Песчинки уходят и приходят полосами поперёк кадра: в каждой сверху вниз или снизу вверх
function queue({ positions }: Shot, picked: Uint32Array, direction: 1 | -1, { normal }: Random): Uint32Array {
  const count = picked.length
  const lateral = new Float32Array(count)
  const score = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const k = picked[i]! * 3
    const [x, y, z] = [positions[k]!, positions[k + 1]!, positions[k + 2]!]
    lateral[i] = 0.89 * x + 0.44 * y + 1.12 * normal()
    score[i] = direction * z + 0.91 * normal() + 0.33 * Math.sin(x * 11 + y)
  }
  const byBand = sortedIndices(lateral)
  const result = new Uint32Array(count)
  for (let band = 0; band < BANDS; band++) {
    const [from, to] = [Math.floor((band * count) / BANDS), Math.floor(((band + 1) * count) / BANDS)]
    result.set(sortedIndices(score, from, to, byBand), from)
  }
  return result.map((i) => picked[i]!)
}

function pick(shot: Shot, count: number, random: Random): Uint32Array {
  const picked = new Uint32Array(count)
  const offset = random.uniform()
  for (let i = 0; i < count; i++) picked[i] = Math.floor((((i + offset) / count) % 1) * shot.count)
  return picked
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

// Готовый буфер для видеокарты: 28 байт на песчинку
export function planRoute(from: Shot, to: Shot, count: number, seed: number): ArrayBuffer {
  const random = createRandom(seed)
  const sources = queue(from, pick(from, count, random), -1, random)
  const targets = queue(to, pick(to, count, random), 1, random)
  // Порядок в буфере случайный: иначе часть песчинок отрезала бы кусок постройки
  const shuffled = new Uint32Array(count)
  for (let i = 0; i < count; i++) {
    const j = Math.floor(random.uniform() * (i + 1))
    shuffled[i] = shuffled[j]!
    shuffled[j] = i
  }

  const buffer = new ArrayBuffer(count * GRAIN_STRIDE)
  const shorts = new Int16Array(buffer)
  const bytes = new Uint8Array(buffer)
  const signed = new Int8Array(buffer)
  const position = 32767 / POSITION_RANGE
  const time = 32767 / TIME_RANGE
  for (let n = 0; n < count; n++) {
    const i = shuffled[n]!
    const [s, t] = [sources[i]! * 3, targets[i]! * 3]
    const [x, y, z] = [from.positions[s]!, from.positions[s + 1]!, from.positions[s + 2]!]
    const [tx, ty, tz] = [to.positions[t]!, to.positions[t + 1]!, to.positions[t + 2]!]
    const chance = random.uniform()
    const spread = [random.normal(), random.normal(), random.normal(), random.normal()]
    const delay = 1.2 * Math.sin(x * 3.1 + y * 0.8) + 1.4 * Math.sin(x * 14 + 0.63 * y + z * 0.52)
    const birth = clamp(19.8 - 1.63 * z - 0.45 * x - 0.24 * y + 0.57 * delay + 1.6 * spread[0]! - 4 * chance ** 7, 0, 23)
    // Низ новой постройки встаёт, пока осыпается низ прежней: пустыня не остаётся пустой
    const end = clamp(29 + 3 * tz - 0.38 * tx - 0.14 * ty + 1.65 * spread[1]! + 0.88 * Math.sin(tx * 6 + ty), 27, 62)
    const at = (n * GRAIN_STRIDE) / 2
    shorts[at] = x * position
    shorts[at + 1] = y * position
    shorts[at + 2] = z * position
    shorts[at + 3] = birth * time
    shorts[at + 4] = tx * position
    shorts[at + 5] = ty * position
    shorts[at + 6] = tz * position
    shorts[at + 7] = end * time
    const b = n * GRAIN_STRIDE + 16
    bytes.set(from.colors.subarray(s, s + 3), b)
    bytes[b + 3] = (0.5 + 0.5 * Math.tanh(5.5 * (chance - 0.32))) * 255
    bytes.set(to.colors.subarray(t, t + 3), b + 4)
    bytes[b + 7] = random.uniform() * 255
    for (let j = 0; j < 4; j++) signed[b + 8 + j] = clamp(spread[j]! / SPREAD_RANGE, -1, 1) * 127
  }
  return buffer
}
