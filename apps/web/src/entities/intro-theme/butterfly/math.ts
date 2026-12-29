export type Vector = [number, number, number]

export const TAU = 2 * Math.PI
export const clamp = (x: number): number => Math.max(0, Math.min(1, x))
export const smooth = (x: number): number => clamp(x) ** 2 * (3 - 2 * clamp(x))
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Тот же ряд чисел, что в прототипе: от него зависят штрихи рисунка и волокна карандаша
export function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}
