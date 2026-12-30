import { describe, expect, it } from 'vitest'
import { createDrop, createGust, DROP_S, GUST_S, moveDrop, moveGust, type Drop, type GustPetal } from './petals'

const SIZES = [[390, 770], [802, 660], [1186, 668], [1920, 1080], [360, 640]].map(([width, height]) => ({ width: width!, height: height! }))
const TRIES = 60
const STEP_S = 0.05

function createRandom(seed = 7) {
  let state = seed
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

function createDrops(size: { width: number; height: number }) {
  const random = createRandom()
  const drops: Drop[] = []
  for (let i = 0; i < TRIES; i++) drops.push(createDrop(size, drops.at(-1), random))
  return drops
}

describe('«Цветение»: лепесток после ответа', () => {
  it.each(SIZES)('при $width×$height отрывается от видимого цветка и уходит за нижний край', (size) => {
    for (const drop of createDrops(size)) {
      const start = moveDrop(drop, 0.2, size)
      const end = moveDrop(drop, DROP_S, size)
      expect(start.x).toBeGreaterThan(0)
      expect(start.x).toBeLessThan(size.width)
      expect(start.y).toBeLessThan(size.height * 0.45)
      expect(end.x).toBeGreaterThan(0)
      expect(end.x).toBeLessThan(size.width)
      expect(end.y - end.size / 2).toBeGreaterThan(size.height)
    }
  })

  it('два раза подряд один цветок не выбирается', () => {
    for (const size of SIZES) {
      const drops = createDrops(size)
      drops.slice(1).forEach((drop, i) => expect(drop.from).not.toBe(drops[i]!.from))
    }
  })

  it('по пути не тает и не задерживается у воды', () => {
    for (const size of SIZES) {
      const drop = createDrop(size, undefined, createRandom())
      for (let t = 1; t < DROP_S - 0.5; t += STEP_S) {
        const [now, next] = [moveDrop(drop, t, size), moveDrop(drop, t + 0.5, size)]
        expect(now.alpha).toBe(1)
        expect(next.y - now.y).toBeGreaterThan(size.height * 0.03)
      }
    }
  })

  it('движется без скачков', () => {
    const size = SIZES[0]!
    for (const drop of createDrops(size)) {
      for (let t = 0; t < DROP_S; t += STEP_S) {
        const [a, b] = [moveDrop(drop, t, size), moveDrop(drop, t + STEP_S, size)]
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(size.height * 0.05)
      }
    }
  })
})

describe('«Цветение»: порыв перед результатом', () => {
  const STEP = 0.02
  const track = (item: GustPetal, size: { width: number; height: number }) =>
    Array.from({ length: Math.ceil(GUST_S / STEP) + 1 }, (_, i) => moveGust(item, i * STEP, size)).filter((petal) => petal !== null)

  it.each(SIZES)('при $width×$height лепестки появляются и исчезают за краями экрана', (size) => {
    for (const item of createGust(createRandom())) {
      const seen = track(item, size)
      const [first, last] = [seen[0]!, seen.at(-1)!]
      expect(Math.min(first.x, first.y) + first.size / 2).toBeLessThan(size.height * 0.03)
      expect(last.x - last.size / 2).toBeGreaterThan(size.width * 0.97)
      expect(moveGust(item, GUST_S, size)).toBeNull()
    }
  })

  it('облако не летит толпой: старты и скорости разные', () => {
    const gust = createGust(createRandom())
    const spread = (values: number[]) => Math.max(...values) / Math.min(...values)
    expect(spread(gust.map((item) => item.seconds))).toBeGreaterThan(1.6)
    const delays = gust.map((item) => item.delay).sort((a, b) => a - b)
    expect(delays.at(-1)! - delays[0]!).toBeGreaterThan(1)
  })
})
