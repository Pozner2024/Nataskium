import { describe, expect, it } from 'vitest'
import { CROP } from './crop'
import { motion } from './motion'

const SCREENS = [[720, 1280], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080], [844, 390]] as const
const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value))

// Те же выражения, что в стилях SunnyDeskScene.vue
function cssView(width: number, height: number) {
  const [cqw, cqh] = [width / 100, height / 100]
  const imageHeight = Math.max(Math.min(CROP['--by-height'] * cqh, CROP['--by-width'] * cqw), CROP['--cover-height'] * cqh, CROP['--cover-width'] * cqw)
  const imageWidth = imageHeight * CROP['--ratio']
  const offset = (screen: number, image: number, summit: number) =>
    clamp(screen - image * (1 - CROP['--margin']), screen / 2 - image * summit, -image * CROP['--margin'])
  return {
    height: (height / imageHeight) * motion.display[1],
    center: [
      (width / 2 - offset(width, imageWidth, CROP['--summit-x'])) / imageWidth,
      (height / 2 - offset(height, imageHeight, CROP['--summit-y'])) / imageHeight,
    ],
  }
}

describe('фон задания', () => {
  it('экран ноутбука — средняя часть картинки озера', () => {
    // Доли высоты экрана: сверху 10 строк из 992 лишние, снизу столько же
    expect(CROP['--lake-top']).toBeCloseTo(10 / 972, 9)
    expect(CROP['--lake-height'] - 1).toBeCloseTo(2 * CROP['--lake-top'], 9)
  })

  it.each(SCREENS)('%i × %i: видна та же часть экрана, что в последнем кадре', (width, height) => {
    const page = cssView(width, height)
    const last = motion.finalView(width / height)
    expect(page.height).toBeCloseTo(last.height, 6)
    expect(page.center[0]).toBeCloseTo(last.center[0], 6)
    expect(page.center[1]).toBeCloseTo(last.center[1], 6)
  })
})
