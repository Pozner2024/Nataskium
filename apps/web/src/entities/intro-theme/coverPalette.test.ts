import { DEFAULT_INTRO_THEME_KEY, introThemeKeySchema } from '@nataskium/shared/schemas'
import { describe, expect, it } from 'vitest'
import { findCoverPalette } from './coverPalette'

const MIN_CONTRAST = 4.5

function hexChannels(hex: string): number[] {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16))
}

// Относительная яркость и контраст по WCAG 2
function luminance(channels: number[]): number {
  const [red = 0, green = 0, blue = 0] = channels.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first: number[], second: number[]): number {
  const [dark = 0, light = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

describe('findCoverPalette', () => {
  for (const key of introThemeKeySchema.options) {
    const { tint, ...colors } = findCoverPalette(key)

    it(`${key}: цвета записаны в нужном виде`, () => {
      expect(tint).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/)
      for (const color of Object.values(colors)) expect(color).toMatch(/^#[0-9a-f]{6}$/)
    })

    it(`${key}: надписи читаются, плашка отличается от кнопки`, () => {
      const card = tint.split(' ').map(Number)
      expect(contrast(hexChannels(colors.text), card)).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(contrast(hexChannels(colors.muted), card)).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(contrast(hexChannels(colors.badgeText), hexChannels(colors.badge))).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(contrast(hexChannels(colors.buttonText), hexChannels(colors.button))).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(colors.badge).not.toBe(colors.button)
    })
  }

  it('без темы и с неизвестным ключом — цвета темы по умолчанию', () => {
    const fallback = findCoverPalette(DEFAULT_INTRO_THEME_KEY)
    expect(findCoverPalette(undefined)).toEqual(fallback)
    expect(findCoverPalette('нет такой')).toEqual(fallback)
  })
})
