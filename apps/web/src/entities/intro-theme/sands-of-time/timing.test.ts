import { describe, expect, it } from 'vitest'
import { DURATION, ERAS, HANDOFF_SECONDS, MORPHS, morphAt, PARTING } from './timing'

const SHORTEST_SECONDS = 6
const LONGEST_SECONDS = 8

describe('«Пески времени»: хронология', () => {
  it('интро длится 6–8 секунд вместе с появлением карточки', () => {
    expect(DURATION).toBeGreaterThanOrEqual(SHORTEST_SECONDS)
    expect(DURATION).toBeLessThanOrEqual(LONGEST_SECONDS)
    expect(HANDOFF_SECONDS).toBeLessThan(DURATION)
    expect(PARTING.until).toBeLessThanOrEqual(DURATION)
  })

  it('эпохи идут по порядку, каждая успевает постоять до следующей', () => {
    expect(MORPHS.map(({ to }) => to)).toEqual(ERAS.slice(1))
    MORPHS.slice(1).forEach((morph, i) => expect(morph.from).toBeGreaterThan(MORPHS[i]!.until))
  })

  it('на границах превращений сооружение цело', () => {
    expect(morphAt(0)).toEqual({ index: 0, progress: 0 })
    MORPHS.forEach(({ from, until }, index) => {
      expect(morphAt(from)).toEqual({ index, progress: 0 })
      expect(morphAt(until)).toEqual({ index, progress: 1 })
    })
    expect(morphAt(DURATION)).toEqual({ index: MORPHS.length - 1, progress: 1 })
  })
})
