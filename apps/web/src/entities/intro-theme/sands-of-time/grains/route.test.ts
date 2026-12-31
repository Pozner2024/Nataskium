import { describe, expect, it } from 'vitest'
import type { Shot } from './film'
import { GRAIN_STRIDE, planRoute, POSITION_RANGE, TIME_RANGE } from './route'

function shot(count: number, offset: number): Shot {
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) positions.set([offset + (i % 10) / 10, (i % 7) / 7, (i * 10) / count], i * 3)
  return { count, positions, colors: new Uint8Array(count * 3).fill(offset + 100) }
}

describe('«Пески времени» кодом: маршрут песка', () => {
  const COUNT = 2000
  const route = planRoute(shot(500, 1), shot(3000, 5), COUNT, 3)
  const shorts = new Int16Array(route)
  const row = (i: number) => (i * GRAIN_STRIDE) / 2
  const at = (i: number, field: number) => (shorts[row(i) + field]! / 32767) * (field % 4 === 3 ? TIME_RANGE : POSITION_RANGE)

  it('на каждую песчинку одна запись, каждая летит от прежней постройки к новой', () => {
    expect(route.byteLength).toBe(COUNT * GRAIN_STRIDE)
    for (let i = 0; i < COUNT; i++) {
      expect(at(i, 0)).toBeGreaterThan(0.9)
      expect(at(i, 0)).toBeLessThan(2.1)
      expect(at(i, 4)).toBeGreaterThan(4.9)
      expect(at(i, 4)).toBeLessThan(6.1)
    }
  })

  it('песчинка отрывается раньше, чем ложится', () => {
    for (let i = 0; i < COUNT; i++) expect(at(i, 3)).toBeLessThan(at(i, 7))
  })

  it('прежняя постройка осыпается сверху, новая растёт снизу', () => {
    const mean = (field: number, value: number, isAbove: boolean) => {
      const picked = Array.from({ length: COUNT }, (_, i) => i).filter((i) => (at(i, value) > 5) === isAbove)
      return picked.reduce((sum, i) => sum + at(i, field), 0) / picked.length
    }
    expect(mean(3, 2, true)).toBeLessThan(mean(3, 2, false))
    expect(mean(7, 6, true)).toBeGreaterThan(mean(7, 6, false))
  })

  it('пока осыпается низ прежней постройки, низ новой уже стоит: пустой пустыни нет', () => {
    const OLD_IS_GONE = 30
    const landed = Array.from({ length: COUNT }, (_, i) => at(i, 7)).filter((end) => end <= OLD_IS_GONE)
    expect(landed.length / COUNT).toBeGreaterThan(0.02)
  })

  it('начало буфера — вся постройка, а не её кусок: слабому устройству хватает части песчинок', () => {
    const heights = Array.from({ length: COUNT / 10 }, (_, i) => at(i, 2))
    expect(Math.min(...heights)).toBeLessThan(1)
    expect(Math.max(...heights)).toBeGreaterThan(9)
  })

  it('один и тот же номер даёт тот же песок', () => {
    expect(new Uint8Array(planRoute(shot(500, 1), shot(3000, 5), COUNT, 3))).toEqual(new Uint8Array(route))
  })
})
