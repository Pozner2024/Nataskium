import { describe, expect, it } from 'vitest'
import { CROP } from './crop'
import { motion } from './motion'

const SCREENS = [[720, 1280], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080], [844, 390]] as const

describe('«Цветение»: фон задания', () => {
  it.each(SCREENS)('%i × %i: видна та же часть заката, что в последнем кадре', (width, height) => {
    // То же выражение, что в стилях BlossomScene.vue
    const imageHeight = Math.max((CROP['--by-height'] * height) / 100, (CROP['--by-width'] * width) / 100)
    expect((height / imageHeight) * motion.display[1]).toBeCloseTo(motion.finalHeight(width / height), 6)
    expect(imageHeight * CROP['--ratio']).toBeGreaterThan(width)
    expect(imageHeight).toBeGreaterThan(height)
  })
})
