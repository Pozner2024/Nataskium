import { describe, expect, it } from 'vitest'
import { pickQuality } from './renderer'

describe('«Числовой код»: качество', () => {
  it('телефон в обеих ориентациях получает одинаковый бюджет и FPS', () => {
    expect(pickQuality(390, 844, 8, false)).toEqual({ pixels: 560_000, dpr: 1.5, fps: 30 })
    expect(pickQuality(844, 390, 8, false)).toEqual(pickQuality(390, 844, 8, false))
  })
  it('низкое окно ноутбука остаётся при 60 к/с', () => {
    expect(pickQuality(1280, 580, 8, false)).toEqual({ pixels: 1_200_000, dpr: 1.65, fps: 60 })
  })
  it('слабый GPU получает облегчённый режим и на большом экране', () => {
    expect(pickQuality(1440, 900, 8, true)).toEqual({ pixels: 350_000, dpr: 1.25, fps: 30 })
    expect(pickQuality(1440, 900, 8, false)).toEqual({ pixels: 1_200_000, dpr: 1.65, fps: 60 })
  })
})
