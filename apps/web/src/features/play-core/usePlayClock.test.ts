import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlayClock } from './usePlayClock'

const START = new Date('2026-01-01T10:00:00Z').getTime()
const SECOND = 1000

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(START)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('usePlayClock', () => {
  it('пауза показывает прошедшее время и не идёт в счёт', () => {
    const clock = usePlayClock(() => false)
    clock.start()
    vi.setSystemTime(START + 5 * SECOND)
    clock.pauseClock()
    expect(clock.startedAt.value).toBeNull()
    expect(clock.elapsedSeconds.value).toBe(5)

    vi.setSystemTime(START + 65 * SECOND)
    clock.resumeClock()
    vi.setSystemTime(START + 67 * SECOND)
    expect(clock.elapsedNow()).toBe(7)
  })

  it('окно открыли до старта: отсчёт начинается с нуля, когда его закроют', () => {
    const clock = usePlayClock(() => false)
    clock.pauseClock()
    clock.start()
    expect(clock.startedAt.value).toBeNull()

    vi.setSystemTime(START + 30 * SECOND)
    clock.resumeClock()
    vi.setSystemTime(START + 34 * SECOND)
    expect(clock.elapsedNow()).toBe(4)
  })

  it('окно открыли до старта и закрыли во время вылета: отсчёт ждёт приземления', () => {
    const clock = usePlayClock(() => false)
    clock.pauseClock()
    clock.start()
    clock.holdClock()
    clock.resumeClock()
    expect(clock.startedAt.value).toBeNull()

    vi.setSystemTime(START + 3 * SECOND)
    clock.restartClock()
    expect(clock.startedAt.value).toBe(START + 3 * SECOND)
  })

  it('после остановки пауза и продолжение часы не запускают', () => {
    let stopped = false
    const clock = usePlayClock(() => stopped)
    clock.start()
    vi.setSystemTime(START + 3 * SECOND)
    clock.stop()
    stopped = true

    clock.pauseClock()
    clock.resumeClock()
    expect(clock.startedAt.value).toBeNull()
    expect(clock.elapsedSeconds.value).toBe(3)
  })
})
