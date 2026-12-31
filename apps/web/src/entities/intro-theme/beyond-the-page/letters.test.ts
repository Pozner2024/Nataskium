import { describe, expect, it } from 'vitest'
import { lettersAt } from './letters'
import { motion } from './motion'

const SCREENS = [['компьютер', 16 / 9], ['телефон', 390 / 844]] as const
const FRAME = 1 / 60
// Дальше этого за кадр буква не улетает даже в вихре: рывка не видно
const LONGEST_STEP = 0.9
const text = (line: number, seconds: number, aspect: number) => lettersAt(seconds, aspect).filter((it) => it.isFirstLine === (line === 0))

describe('«За пределами страницы»: буквы', () => {
  it.each(SCREENS)('%s: каждая буква в каждый момент стоит на настоящем месте', (_, aspect) => {
    for (let seconds = 0; seconds <= motion.duration; seconds += 0.1) {
      for (const { matrix, gold, light } of lettersAt(seconds, aspect)) {
        expect([...matrix, gold, light].every(Number.isFinite)).toBe(true)
        expect(gold).toBeGreaterThanOrEqual(0)
        expect(gold).toBeLessThanOrEqual(1)
      }
    }
  })

  it('на закрытой книге букв левой страницы ещё нет', () => {
    expect(text(0, 1, 16 / 9)).toEqual([])
  })

  it('первая строка поднимается с бумаги чернильной и становится золотой', () => {
    const [printed, flying] = [motion.lines.from[0] - 0.05, motion.tunnel.from].map((seconds) => text(0, seconds, 16 / 9))
    expect(printed!.map(({ char }) => char).sort()).toEqual([...'Everywordopensanewdoor.'].sort())
    expect(printed!.every(({ gold }) => gold === 0)).toBe(true)
    expect(flying!.every(({ gold }) => gold === 1)).toBe(true)
  })

  it('полёт первой строки без рывков', () => {
    let before = text(0, motion.lines.from[0], 16 / 9)
    for (let seconds = motion.lines.from[0] + FRAME; seconds < motion.scatter.from; seconds += FRAME) {
      const now = text(0, seconds, 16 / 9)
      if (now.length === before.length) now.forEach(({ place }, i) => expect(Math.hypot(...place.map((x, k) => x - before[i]!.place[k]!))).toBeLessThan(LONGEST_STEP))
      before = now
    }
  })

  it.each(SCREENS)('%s: к концу узор застыл', (_, aspect) => {
    const settled = lettersAt(motion.scatter.from + motion.scatter.spread + motion.scatter.length, aspect)
    expect(settled.length).toBeGreaterThan(200)
    const last = lettersAt(motion.duration, aspect)
    expect(last).toHaveLength(settled.length)
    last.forEach(({ place }, i) => place.forEach((x, k) => expect(x).toBeCloseTo(settled[i]!.place[k]!, 2)))
  })
})
