import { describe, expect, it } from 'vitest'
import { RED, VIOLET } from './optics'
import { SPECTRUM_HEIGHT, SPECTRUM_WIDTH, bakeSpectrum, rowSigma, spectrumPosition, wavelengthColour } from './spectrum'

const dominant = (wavelength: number) => {
  const colour = wavelengthColour(wavelength)
  return colour.indexOf(Math.max(...colour))
}

describe('спектр', () => {
  it('порядок цветов: фиолетовый, синий, зелёный, красный', () => {
    expect([0.42, 0.46, 0.53, 0.65].map(dominant)).toEqual([2, 2, 1, 0])
    const [red, green] = wavelengthColour(0.42)
    expect(red).toBeGreaterThan(green)
  })

  it('цвета меняются непрерывно и остаются в охвате sRGB', () => {
    let previous = wavelengthColour(VIOLET)
    for (let wavelength = VIOLET; wavelength <= RED; wavelength += 0.001) {
      const colour = wavelengthColour(wavelength)
      colour.forEach((value, channel) => {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(Math.abs(value - previous[channel]!)).toBeLessThan(0.08)
      })
      previous = colour
    }
  })

  it('место в веере растёт от фиолетового края к красному', () => {
    expect(spectrumPosition(VIOLET)).toBeCloseTo(0)
    expect(spectrumPosition(RED)).toBeCloseTo(1)
    expect(spectrumPosition(0.5)).toBeGreaterThan(spectrumPosition(0.45))
  })

  it('неразделённый луч белый, разделённый — цветной', () => {
    const data = bakeSpectrum()
    const texel = (row: number, column: number) => [0, 1, 2].map((channel) => data[(row * SPECTRUM_WIDTH + column) * 4 + channel]!)
    const white = texel(SPECTRUM_HEIGHT - 1, SPECTRUM_WIDTH / 2)
    for (const value of white) expect(value).toBeCloseTo(1, 1)
    const wide = Array.from({ length: SPECTRUM_WIDTH }, (_, column) => texel(2, column))
    expect(rowSigma(2)).toBeLessThan(0.02)
    expect(Math.max(...wide.map((colour) => Math.max(...colour) - Math.min(...colour)))).toBeGreaterThan(0.02)
  })
})
