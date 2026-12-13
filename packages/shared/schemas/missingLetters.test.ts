import { describe, expect, it } from 'vitest'
import {
  extractAllMissingLettersAnswers,
  missingLettersContentSchema,
  missingLettersInputSchema,
  playMissingLettersResponseSchema,
} from './missingLetters'

const BASE_SETTINGS = {
  title: 'Безударные гласные',
  showAnswers: true,
  gradingScale: 'five' as const,
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' as const },
  introTheme: 'nataskium-night' as const,
}

describe('missingLettersContentSchema', () => {
  it('принимает валидный формат words в режимах keyboard и choices', () => {
    const keyboard = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'keyboard',
      items: [
        { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: [] }] },
        { word: 'корова', hint: '', imageId: null, gaps: [{ start: 1, end: 2, distractors: [] }] },
      ],
    })
    expect(keyboard.success).toBe(true)

    const choices = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'choices',
      items: [
        { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
        { word: 'учиться', gaps: [{ start: 3, end: 7, distractors: ['тся'] }] },
      ],
    })
    expect(choices.success).toBe(true)
  })

  it('принимает валидный формат text с несколькими пропусками', () => {
    const parsed = missingLettersContentSchema.safeParse({
      format: 'text',
      answerMode: 'choices',
      text: 'В лесу растёт берёза.',
      gaps: [
        { start: 8, end: 9, distractors: ['о'] },
        { start: 17, end: 18, distractors: ['е', 'о'] },
      ],
    })
    expect(parsed.success).toBe(true)
  })

  it('отклоняет смежные пропуски, пропуск пробела, полностью скрытое слово и длину > 4', () => {
    const adjacent = missingLettersContentSchema.safeParse({
      format: 'text',
      answerMode: 'keyboard',
      text: 'молоко и корова',
      gaps: [
        { start: 1, end: 2, distractors: [] },
        { start: 2, end: 3, distractors: [] },
      ],
    })
    expect(adjacent.success).toBe(false)

    const spaceGap = missingLettersContentSchema.safeParse({
      format: 'text',
      answerMode: 'keyboard',
      text: 'лес и река',
      gaps: [
        { start: 3, end: 4, distractors: [] },
        { start: 7, end: 8, distractors: [] },
      ],
    })
    expect(spaceGap.success).toBe(false)

    const allHidden = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'keyboard',
      items: [
        { word: 'дом', gaps: [{ start: 0, end: 3, distractors: [] }] },
        { word: 'лес', gaps: [{ start: 1, end: 2, distractors: [] }] },
      ],
    })
    expect(allHidden.success).toBe(false)

    const tooLongGap = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'keyboard',
      items: [
        { word: 'молоко', gaps: [{ start: 0, end: 5, distractors: [] }] },
        { word: 'корова', gaps: [{ start: 1, end: 2, distractors: [] }] },
      ],
    })
    expect(tooLongGap.success).toBe(false)
  })

  it('отклоняет дубликат ответа в distractors и distractors в режиме keyboard', () => {
    const dupAnswer = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'choices',
      items: [
        { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: ['О'] }] },
        { word: 'корова', gaps: [{ start: 1, end: 2, distractors: ['а'] }] },
      ],
    })
    expect(dupAnswer.success).toBe(false)

    const keyboardWithDistractors = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'keyboard',
      items: [
        { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: ['а'] }] },
        { word: 'корова', gaps: [{ start: 1, end: 2, distractors: [] }] },
      ],
    })
    expect(keyboardWithDistractors.success).toBe(false)
  })

  it('сохраняет точные индексы пропусков при нормализации пробелов и CRLF', () => {
    const wordsParsed = missingLettersContentSchema.safeParse({
      format: 'words',
      answerMode: 'choices',
      items: [
        // В сырой строке "  мо  локо  ": буква "о" на индексе 3..4
        { word: '  мо  локо  ', gaps: [{ start: 3, end: 4, distractors: ['а', 'е'] }] },
        { word: ' корова ', gaps: [{ start: 2, end: 3, distractors: ['а', 'у'] }] },
      ],
    })
    expect(wordsParsed.success).toBe(true)
    if (wordsParsed.success && wordsParsed.data.format === 'words') {
      expect(wordsParsed.data.items[0]?.word).toBe('мо локо')
      expect(wordsParsed.data.items[0]?.gaps[0]).toMatchObject({ start: 1, end: 2 })
      expect(wordsParsed.data.items[1]?.word).toBe('корова')
      expect(wordsParsed.data.items[1]?.gaps[0]).toMatchObject({ start: 1, end: 2 })
    }

    const textParsed = missingLettersContentSchema.safeParse({
      format: 'text',
      answerMode: 'keyboard',
      // "  в лесу\r\n  берёза  ": "е" в лесу на 5..6, "ё" в берёза на 15..16
      text: '  в лесу\r\n  берёза  ',
      gaps: [
        { start: 5, end: 6, distractors: [] },
        { start: 15, end: 16, distractors: [] },
      ],
    })
    expect(textParsed.success).toBe(true)
    if (textParsed.success && textParsed.data.format === 'text') {
      expect(textParsed.data.text).toBe('в лесу\n  берёза')
      expect(extractAllMissingLettersAnswers(textParsed.data)).toEqual(['е', 'ё'])
    }
  })

  it('приводит NFD к NFC и принимает полный missingLettersInputSchema', () => {
    const parsed = missingLettersInputSchema.safeParse({
      ...BASE_SETTINGS,
      content: {
        format: 'words',
        answerMode: 'keyboard',
        items: [
          { word: 'бере\u0308за', gaps: [{ start: 3, end: 4, distractors: [] }] },
          { word: 'корова', gaps: [{ start: 1, end: 2, distractors: [] }] },
        ],
      },
    })
    expect(parsed.success).toBe(true)
    if (parsed.success && parsed.data.content.format === 'words') {
      expect(parsed.data.content.items[0]?.word).toBe('берёза')
    }
  })

  it('strict-схема публичного ответа блокирует утечку скрытых полей', () => {
    const leaked = playMissingLettersResponseSchema.safeParse({
      type: 'missingletters',
      title: 'Слова',
      showAnswers: true,
      version: 'v1',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      answerMode: 'choices',
      content: {
        format: 'words',
        items: [
          { segments: ['м', 'локо'], hint: '', imageUrl: null, choices: [['о', 'а']], gapLength: 1 },
          { segments: ['к', 'рова'], hint: '', imageUrl: null, choices: [['о', 'а']] },
        ],
      },
    })
    expect(leaked.success).toBe(false)
  })
})
