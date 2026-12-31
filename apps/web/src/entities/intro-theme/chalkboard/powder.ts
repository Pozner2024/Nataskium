import type { Drawing } from './motion'

const CRUMBS = 480
const PUFFS = 60

export function prepareMarks(points: Drawing, light: boolean, includeMarks = true) {
  const marks = new Float32Array(includeMarks ? points.length * 4 : 0)
  if (includeMarks) points.forEach(({ x, y, radius, time }, index) => {
    marks.set([x, y, radius, time], index * 4)
  })

  let seed = 833
  function random() {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }

  const dust: number[] = []
  function scatter(count: number, puff: boolean) {
    for (let index = 0; index < count; index++) {
      const sample = (index + random()) / count
      const { x, y, time } = points[Math.floor(sample * points.length)]!
      const size = puff ? 12 + random() * 15 : 1.05 + random() ** 1.7 * 2.8
      const vx = (random() - 0.5) * 52
      const vy = 4 - random() * 32
      const life = (puff ? 0.25 : 0.18) + random() * 0.25
      dust.push(x, y, size, time, vx, vy, life, random())
    }
  }
  scatter(light ? CRUMBS / 2 : CRUMBS, false)
  scatter(light ? PUFFS / 2 : PUFFS, true)
  return { marks, dust: new Float32Array(dust) }
}
