import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_KINDS,
  FLIP_PAIRS_ACTIVITY,
  FLIP_PAIRS_CARD_TEXT_MAX_LENGTH,
  MAX_FLIP_PAIRS,
  MIN_FLIP_PAIRS,
  flipPairsInputSchema,
  playActivityResponseSchema,
  playFlipPairsResponseSchema,
} from './index'

const IMAGE_A = '11111111-1111-4111-8111-111111111111'
const IMAGE_B = '22222222-2222-4222-8222-222222222222'

const cards = (count: number) => Array.from({ length: count }, (_, i) => ({ text: `Карточка ${i + 1}`, imageId: null }))

const flipPairs = (overrides: Record<string, unknown> = {}) => ({
  title: 'Животные',
  cards: cards(3),
  ...overrides,
})

function issues(input: unknown) {
  const result = flipPairsInputSchema.safeParse(input)
  return result.success ? [] : result.error.issues
}

describe('flipPairsInputSchema', () => {
  it('тип задания зарегистрирован в ACTIVITY_KINDS', () => {
    expect(FLIP_PAIRS_ACTIVITY).toBe('flippairs')
    expect(ACTIVITY_KINDS).toContain('flippairs')
  })

  it('принимает 2..12 карточек и отклоняет 1 и 13', () => {
    expect(flipPairsInputSchema.safeParse(flipPairs({ cards: cards(MIN_FLIP_PAIRS) })).success).toBe(true)
    expect(flipPairsInputSchema.safeParse(flipPairs({ cards: cards(MAX_FLIP_PAIRS) })).success).toBe(true)
    expect(flipPairsInputSchema.safeParse(flipPairs({ cards: cards(MIN_FLIP_PAIRS - 1) })).success).toBe(false)
    expect(flipPairsInputSchema.safeParse(flipPairs({ cards: cards(MAX_FLIP_PAIRS + 1) })).success).toBe(false)
  })

  it('разрешает только текст, только картинку и оба вместе, но отклоняет пустую карточку', () => {
    const valid = flipPairs({
      cards: [
        { text: 'Кот', imageId: null },
        { text: '', imageId: IMAGE_A },
        { text: 'Собака', imageId: IMAGE_B },
      ],
    })
    expect(flipPairsInputSchema.safeParse(valid).success).toBe(true)

    const empty = issues(flipPairs({ cards: [{ text: '   ', imageId: null }, { text: 'Кот', imageId: null }] }))
    expect(empty[0]?.path).toEqual(['cards', 0, 'text'])
    expect(empty[0]?.message).toBe('Text or image is required')
  })

  it('ограничивает длину текста 60 символами', () => {
    const at = (text: string) => flipPairs({ cards: [{ text, imageId: null }, { text: 'Другая', imageId: null }] })
    expect(flipPairsInputSchema.safeParse(at('a'.repeat(FLIP_PAIRS_CARD_TEXT_MAX_LENGTH))).success).toBe(true)
    expect(flipPairsInputSchema.safeParse(at('a'.repeat(FLIP_PAIRS_CARD_TEXT_MAX_LENGTH + 1))).success).toBe(false)
  })

  it('отклоняет дубликат imageId и дубликат текста без картинки, но разрешает одинаковый текст с картинкой', () => {
    const dupImage = issues(
      flipPairs({
        cards: [
          { text: 'А', imageId: IMAGE_A },
          { text: 'Б', imageId: IMAGE_A },
        ],
      }),
    )
    expect(dupImage[0]?.path).toEqual(['cards', 1, 'imageId'])
    expect(dupImage[0]?.message).toBe('Duplicate image')

    const dupText = issues(
      flipPairs({
        cards: [
          { text: 'Кот   рыжий', imageId: null },
          { text: '  кот рыжий ', imageId: null },
        ],
      }),
    )
    expect(dupText[0]?.path).toEqual(['cards', 1, 'text'])
    expect(dupText[0]?.message).toBe('Duplicate card')

    const sameTextWithImage = flipPairs({
      cards: [
        { text: 'Кот', imageId: null },
        { text: 'Кот', imageId: IMAGE_A },
      ],
    })
    expect(flipPairsInputSchema.safeParse(sameTextWithImage).success).toBe(true)
  })

  it('всегда выставляет showAnswers: false и gradingScale: null и отклоняет другие значения', () => {
    const parsed = flipPairsInputSchema.parse(flipPairs())
    expect(parsed.showAnswers).toBe(false)
    expect(parsed.gradingScale).toBeNull()

    expect(flipPairsInputSchema.safeParse(flipPairs({ showAnswers: true })).success).toBe(false)
    expect(flipPairsInputSchema.safeParse(flipPairs({ gradingScale: 'five' })).success).toBe(false)
  })
})

describe('playFlipPairsResponseSchema', () => {
  it('валидирует удвоенную колоду и входит в playActivityResponseSchema', () => {
    const payload = {
      type: 'flippairs' as const,
      title: 'Животные',
      version: 'v1',
      timer: { mode: 'none' as const },
      introTheme: 'nataskium-night' as const,
      cards: [
        { pairId: 0, text: 'Кот', imageUrl: null },
        { pairId: 1, text: 'Пёс', imageUrl: 'https://cdn.example.com/dog.webp' },
        { pairId: 0, text: 'Кот', imageUrl: null },
        { pairId: 1, text: 'Пёс', imageUrl: 'https://cdn.example.com/dog.webp' },
      ],
    }
    expect(playFlipPairsResponseSchema.safeParse(payload).success).toBe(true)
    expect(playActivityResponseSchema.safeParse(payload).success).toBe(true)
  })
})
