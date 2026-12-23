import { describe, expect, it } from 'vitest'
import { anagramItemSchema } from './anagram'
import { emailSchema, displayNameSchema, loginPasswordSchema, passwordSchema } from './auth'
import { crosswordWordTextSchema } from './crossword'
import { playFillBlanksFinishInputSchema } from './fillBlanks'
import { flipPairsCardSchema } from './flipPairs'
import { playGroupSortAnswerSchema } from './groupSort'
import { missingLettersOptionSchema, missingLettersWordItemSchema } from './missingLetters'
import { optionSchema } from './quiz'
import { wordSearchWordTextSchema } from './wordSearch'

// Знаки разного класса вперемешку: NFC на такой цепочке работает квадратично и занял бы секунды
const HOSTILE = 'a' + '\u0315\u0300'.repeat(48_000)
const MAX_PARSE_MS = 200
const gaps = [{ start: 0, end: 1 }]

const SCHEMAS = [
  ['email', emailSchema, HOSTILE],
  ['пароль', passwordSchema, HOSTILE],
  ['пароль входа', loginPasswordSchema, HOSTILE],
  ['имя', displayNameSchema, HOSTILE],
  ['слово анаграммы', anagramItemSchema, { word: HOSTILE, hint: '' }],
  ['слово кроссворда', crosswordWordTextSchema, HOSTILE],
  ['слово поиска слов', wordSearchWordTextSchema, HOSTILE],
  ['вариант пропущенных букв', missingLettersOptionSchema, HOSTILE],
  ['слово пропущенных букв', missingLettersWordItemSchema, { word: HOSTILE, gaps }],
  ['подсказка пропущенных букв', missingLettersWordItemSchema, { word: 'слово', hint: HOSTILE, gaps }],
  ['вариант викторины', optionSchema, { text: HOSTILE, isCorrect: true }],
  ['карточка', flipPairsCardSchema, { text: HOSTILE }],
  ['ответ сортировки', playGroupSortAnswerSchema, { item: HOSTILE, groupIndex: 0 }],
  ['ответ пропусков', playFillBlanksFinishInputSchema, { version: 'v', answers: [HOSTILE] }],
] as const

describe('длина проверяется до нормализации Unicode', () => {
  it.each(SCHEMAS)('%s: длинный текст отклоняется сразу', (_name, schema, input) => {
    const startedAt = performance.now()
    const result = schema.safeParse(input)

    expect(result.success).toBe(false)
    expect(performance.now() - startedAt).toBeLessThan(MAX_PARSE_MS)
  })

  it('разложенные буквы предельной длины по-прежнему принимаются', () => {
    // ǖ в NFD — три единицы вместо одной
    const decomposed = (length: number) => 'ǖ'.repeat(length).normalize('NFD')

    expect(crosswordWordTextSchema.parse(decomposed(20))).toBe('ǖ'.repeat(20))
    expect(wordSearchWordTextSchema.parse(decomposed(12))).toBe('ǖ'.repeat(12))
    expect(missingLettersOptionSchema.parse(decomposed(4))).toBe('ǖ'.repeat(4))
    expect(loginPasswordSchema.parse(decomposed(128))).toBe('ǖ'.repeat(128))
  })
})
