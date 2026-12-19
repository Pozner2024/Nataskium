import { describe, expect, it } from 'vitest'
import { isStatsSupportedActivity, playPuzzleResponseSchema, puzzleInputSchema } from './index'

const IMAGE_ID = '11111111-1111-4111-8111-111111111111'
const INPUT = { title: 'Планеты', content: { imageId: IMAGE_ID, size: 3 } }

describe('Пазлы', () => {
  it.each([2, 3, 4, 5])('принимает сетку со стороной %i без оценки и показа ответов', (size) => {
    const content = { imageId: IMAGE_ID, size }
    expect(puzzleInputSchema.parse({ ...INPUT, content })).toMatchObject({ content, gradingScale: null, showAnswers: false })
  })

  it('не допускает оценивание и сбор статистики', () => {
    expect(puzzleInputSchema.safeParse({ ...INPUT, gradingScale: 'five' }).success).toBe(false)
    expect(puzzleInputSchema.safeParse({ ...INPUT, showAnswers: true }).success).toBe(false)
    expect(isStatsSupportedActivity('puzzle')).toBe(false)
  })

  it.each([
    { imageId: IMAGE_ID, size: 1 },
    { imageId: IMAGE_ID, size: 6 },
    { imageId: IMAGE_ID, size: 2.5 },
    { imageId: null, size: 3 },
    { imageUrl: 'https://example.org/picture.jpg', size: 3 },
    { imageId: IMAGE_ID, size: 3, imageUrl: 'https://example.org/picture.jpg' },
  ])('отклоняет недопустимое содержимое %j', (content) => {
    expect(puzzleInputSchema.safeParse({ ...INPUT, content }).success).toBe(false)
  })

  it('игра принимает только публичный HTTP(S) URL картинки без служебных полей', () => {
    const play = {
      type: 'puzzle', version: 'v1', title: INPUT.title, size: 5, imageUrl: 'https://example.org/picture.jpg',
      timer: { mode: 'none' }, introTheme: 'nataskium-night',
    }
    expect(playPuzzleResponseSchema.safeParse(play).success).toBe(true)
    expect(playPuzzleResponseSchema.safeParse({ ...play, size: 6 }).success).toBe(false)
    expect(playPuzzleResponseSchema.safeParse({ ...play, imageUrl: 'data:image/svg+xml,<svg/>' }).success).toBe(false)
    expect(playPuzzleResponseSchema.safeParse({ ...play, imageId: IMAGE_ID }).success).toBe(false)
    expect(playPuzzleResponseSchema.safeParse({ ...play, shareToken: 'a'.repeat(22) }).success).toBe(false)
  })
})
