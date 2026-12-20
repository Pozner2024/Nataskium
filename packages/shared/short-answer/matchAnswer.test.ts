import { describe, expect, it } from 'vitest'
import {
  damerauLevenshtein,
  isShortAnswerMatch,
  maxTyposForWord,
  normalizeShortAnswer,
  tokenizeShortAnswer,
} from './matchAnswer'

describe('normalizeShortAnswer & tokenizeShortAnswer', () => {
  it('нормализует пробелы, регистр, ё→е, апострофы и Unicode NFC', () => {
    expect(normalizeShortAnswer('  ЁЖик   в   тумане  ')).toBe('ежик в тумане')
    expect(normalizeShortAnswer('d’Artagnan')).toBe("d'artagnan")
    expect(normalizeShortAnswer('cafe\u0301')).toBe('café')
  })

  it('обрезает краевую пунктуацию, но сохраняет ведущий минус у отрицательных чисел', () => {
    expect(tokenizeShortAnswer('  сахар!  ')).toEqual(['сахар'])
    expect(tokenizeShortAnswer('«Париж».')).toEqual(['париж'])
    expect(tokenizeShortAnswer('-5')).toEqual(['-5'])
    expect(tokenizeShortAnswer('−5')).toEqual(['-5'])
    expect(tokenizeShortAnswer('...')).toEqual([])
  })

  it('разбивает внутренние дефисы между буквами', () => {
    expect(tokenizeShortAnswer('Санкт-Петербург')).toEqual(['санкт', 'петербург'])
    expect(tokenizeShortAnswer('Санкт Петербург')).toEqual(['санкт', 'петербург'])
  })
})

describe('damerauLevenshtein & maxTyposForWord', () => {
  it('считает перестановку соседних букв как 1 операцию', () => {
    expect(damerauLevenshtein('сахар', 'сахра')).toBe(1)
    expect(damerauLevenshtein('сахар', 'сехар')).toBe(1)
    expect(damerauLevenshtein('сахар', 'сахара')).toBe(1)
    expect(damerauLevenshtein('сахар', 'сахр')).toBe(1)
    expect(damerauLevenshtein('сахар', 'салат')).toBe(2)
  })

  it('выбирает порог по длине и запрещает опечатки в словах с цифрами', () => {
    expect(maxTyposForWord('кот')).toBe(0)
    expect(maxTyposForWord('вода')).toBe(0)
    expect(maxTyposForWord('сахар')).toBe(1)
    expect(maxTyposForWord('картошка')).toBe(1)
    expect(maxTyposForWord('фотосинтез')).toBe(2)
    expect(maxTyposForWord('1945')).toBe(0)
    expect(maxTyposForWord('h2o')).toBe(0)
    expect(maxTyposForWord('2026год')).toBe(0)
  })
})

describe('isShortAnswerMatch', () => {
  it('засчитывает сахар / сахара / сехар / сахра, но отклоняет другое слово (салат)', () => {
    expect(isShortAnswerMatch('сахар', ['сахар'])).toBe(true)
    expect(isShortAnswerMatch('Сахара', ['сахар'])).toBe(true)
    expect(isShortAnswerMatch('сехар', ['сахар'])).toBe(true)
    expect(isShortAnswerMatch('сахра', ['сахар'])).toBe(true)
    expect(isShortAnswerMatch('сахр', ['сахар'])).toBe(true)
    expect(isShortAnswerMatch('сахар.', ['сахар'])).toBe(true)
    expect(isShortAnswerMatch('салат', ['сахар'])).toBe(false)
  })

  it('требует точного совпадения для коротких слов (1–4 символа) и чисел', () => {
    expect(isShortAnswerMatch('кот', ['кот'])).toBe(true)
    expect(isShortAnswerMatch('кит', ['кот'])).toBe(false)
    expect(isShortAnswerMatch('на', ['да'])).toBe(false)
    expect(isShortAnswerMatch('1945', ['1945'])).toBe(true)
    expect(isShortAnswerMatch('1946', ['1945'])).toBe(false)
    expect(isShortAnswerMatch('-5', ['-5'])).toBe(true)
    expect(isShortAnswerMatch('−5', ['-5'])).toBe(true)
    expect(isShortAnswerMatch('5', ['-5'])).toBe(false)
    expect(isShortAnswerMatch('h2o', ['H2O'])).toBe(true)
    expect(isShortAnswerMatch('H3O', ['H2O'])).toBe(false)
  })

  it('допускает до 2 ошибок в длинных словах (9+ символов)', () => {
    expect(isShortAnswerMatch('фотасинтес', ['фотосинтез'])).toBe(true)
    expect(isShortAnswerMatch('фатасинтес', ['фотосинтез'])).toBe(false)
  })

  it('проверяет ответы из 2 слов пословно и уравнивает дефис с пробелом', () => {
    expect(isShortAnswerMatch('белой медвед', ['белый медведь'])).toBe(true)
    expect(isShortAnswerMatch('Санкт Петербург', ['Санкт-Петербург'])).toBe(true)
    expect(isShortAnswerMatch('Санкт-Петербург', ['Санкт Петербург'])).toBe(true)
    expect(isShortAnswerMatch('санктпетербург', ['Санкт-Петербург'])).toBe(false)
    expect(isShortAnswerMatch('новый', ['новый год'])).toBe(false)
  })

  it('проверяет синонимы и отклоняет пустой ввод', () => {
    expect(isShortAnswerMatch('четыри', ['4', 'четыре'])).toBe(true)
    expect(isShortAnswerMatch('4', ['4', 'четыре'])).toBe(true)
    expect(isShortAnswerMatch('   ', ['сахар'])).toBe(false)
    expect(isShortAnswerMatch('...', ['сахар'])).toBe(false)
  })

  it('корректно работает с диакритикой и ё', () => {
    expect(isShortAnswerMatch('елка', ['ёлка'])).toBe(true)
    expect(isShortAnswerMatch('cafe\u0301', ['café'])).toBe(true)
  })
})

describe('значимые знаки короткого ответа', () => {
  it.each([
    ['(-5)', '5', false],
    ['(−5)', '(-5)', true],
    ['+5', '5', false],
    ['C++', 'C', false],
    ['C#', 'C', false],
    ['x = −y', 'x = y', false],
    ['(-x)', 'x', false],
    ['x-y', 'x y', false],
    ['f(x)', 'f(x', false],
    ['5%', '5', false],
    ['C++', 'c++', true],
    ['n', 'n!', false],
    ['n!', 'n!', true],
    ['n', 'n!!', false],
    ['a b', 'a! b!', false],
    ['a! b!', 'a! b!', true],
    ['(n)', '(n)!', false],
    ['(n)!', '(n)!', true],
    ['сахар!', 'сахар', true],
    ['да!', 'да', true],
    ['Витамин А!', 'Витамин А', true],
    ['План Б!', 'План Б', true],
    ['Это я!', 'Это я', true],
  ] as const)('сравнивает %s с эталоном %s', (answer, expected, matches) => {
    expect(isShortAnswerMatch(answer, [expected])).toBe(matches)
  })
})
