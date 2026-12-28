// Градиентный шум Перлина в несколько октав, результат около 0–1, как у текстуры Noise в Blender
const SIZE = 256

export function createNoise() {
  const table = new Uint8Array(SIZE * 2)
  for (let i = 0; i < SIZE; i++) table[i] = i
  let seed = 19
  for (let i = SIZE - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = seed % (i + 1)
    const swap = table[i]!
    table[i] = table[j]!
    table[j] = swap
  }
  table.copyWithin(SIZE, 0, SIZE)

  const slope = (hash: number, x: number, y: number, z: number) => {
    const h = hash & 15
    const u = h < 8 ? x : y
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z
    return (h & 1 ? -u : u) + (h & 2 ? -v : v)
  }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

  function perlin(x: number, y: number, z: number): number {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
    const dx = x - i, dy = y - j, dz = z - k
    const u = fade(dx), v = fade(dy), w = fade(dz)
    const a = table[i & 255]! + (j & 255), b = table[(i + 1) & 255]! + (j & 255)
    const aa = table[a & 511]! + (k & 255), ab = table[(a + 1) & 511]! + (k & 255)
    const ba = table[b & 511]! + (k & 255), bb = table[(b + 1) & 511]! + (k & 255)
    const edge = (p: number, q: number, y1: number, z1: number) => {
      const from = slope(table[p]!, dx, y1, z1)
      return from + u * (slope(table[q]!, dx - 1, y1, z1) - from)
    }
    const near = edge(aa, ba, dy, dz)
    const nearSide = near + v * (edge(ab, bb, dy - 1, dz) - near)
    const far = edge((aa + 1) & 511, (ba + 1) & 511, dy, dz - 1)
    const farSide = far + v * (edge((ab + 1) & 511, (bb + 1) & 511, dy - 1, dz - 1) - far)
    return nearSide + w * (farSide - nearSide)
  }

  return (x: number, y: number, z: number, octaves: number): number => {
    let sum = 0
    let total = 0
    let weight = 1
    for (let i = 0; i <= octaves; i++) {
      const scale = 1 << i
      sum += perlin(x * scale + i * 17.3, y * scale, z * scale) * weight
      total += weight
      weight /= 2
    }
    return 0.5 + (sum / total) * 0.5
  }
}
