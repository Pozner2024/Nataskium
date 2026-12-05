import { describe, expect, it } from 'vitest'
import {
  WORD_SEARCH_DIRECTIONS,
  WORD_SEARCH_STRAIGHT_DIRECTIONS,
  generateWordSearchLayout,
  splitWordSearchCells,
  validateWordSearchContent,
  wordSearchCellKey,
  wordSearchEndCell,
  wordSearchStepOf,
  type WordSearchDirection,
  type WordSearchLayout,
} from './index'

function segmentSignature(r1: number, c1: number, r2: number, c2: number): string {
  if (r1 < r2 || (r1 === r2 && c1 <= c2)) {
    return `${r1},${c1}:${r2},${c2}`
  }
  return `${r2},${c2}:${r1},${c1}`
}

function countExtraOccurrences(layout: WordSearchLayout): number {
  const directions: readonly WordSearchDirection[] = layout.allowDiagonals
    ? WORD_SEARCH_DIRECTIONS
    : WORD_SEARCH_STRAIGHT_DIRECTIONS

  const realSegments = new Set(
    layout.words.map((entry) => {
      const end = wordSearchEndCell(entry)
      return segmentSignature(entry.row, entry.col, end.row, end.col)
    }),
  )

  const scanSteps: Array<[number, number]> = []
  for (const dir of directions) {
    const [dr, dc] = wordSearchStepOf(dir)
    scanSteps.push([dr, dc], [-dr, -dc])
  }

  let extras = 0
  for (const entry of layout.words) {
    const keys = splitWordSearchCells(entry.word).map(wordSearchCellKey)
    const len = keys.length

    for (const [dr, dc] of scanSteps) {
      for (let r = 0; r < layout.height; r++) {
        const endR = r + dr * (len - 1)
        if (endR < 0 || endR >= layout.height) continue

        for (let c = 0; c < layout.width; c++) {
          const endC = c + dc * (len - 1)
          if (endC < 0 || endC >= layout.width) continue

          const sig = segmentSignature(r, c, endR, endC)
          if (realSegments.has(sig)) continue

          let matches = true
          for (let i = 0; i < len; i++) {
            if (wordSearchCellKey(layout.grid[r + dr * i]![c + dc * i]!) !== keys[i]) {
              matches = false
              break
            }
          }
          if (matches) extras += 1
        }
      }
    }
  }

  return extras
}

describe('generateWordSearchLayout', () => {
  it('детерминирован при одинаковом seed и меняет раскладку при смене seed', () => {
    const words = ['Космос', 'Планета', 'Ракета', 'Звезда']
    const first = generateWordSearchLayout(words, { allowDiagonals: true }, 42)
    const repeat = generateWordSearchLayout(words, { allowDiagonals: true }, 42)
    const other = generateWordSearchLayout(words, { allowDiagonals: true }, 99)

    expect(first.ok).toBe(true)
    expect(repeat.ok).toBe(true)
    expect(other.ok).toBe(true)
    if (!first.ok || !repeat.ok || !other.ok) return

    expect(first).toEqual(repeat)
    expect(first).not.toEqual(other)
    expect(validateWordSearchContent(first)).toBeNull()
    expect(validateWordSearchContent(other)).toBeNull()
  })

  it('корректно работает с кириллицей, латиницей и диакритикой (äöüß, éèç)', () => {
    const cyrillic = generateWordSearchLayout(['Ёлка', 'Солнце', 'Река', 'Облако'], { allowDiagonals: false }, 7)
    expect(cyrillic.ok).toBe(true)
    if (cyrillic.ok) {
      expect(validateWordSearchContent(cyrillic)).toBeNull()
      for (const row of cyrillic.grid) {
        for (const cell of row) {
          expect(/\p{Script=Cyrillic}/u.test(cell)).toBe(true)
        }
      }
    }

    const latin = generateWordSearchLayout(['Planet', 'Rocket', 'Galaxy', 'Comet'], { allowDiagonals: false }, 7)
    expect(latin.ok).toBe(true)
    if (latin.ok) {
      expect(validateWordSearchContent(latin)).toBeNull()
      for (const row of latin.grid) {
        for (const cell of row) {
          expect(/\p{Script=Latin}/u.test(cell)).toBe(true)
        }
      }
    }

    const german = generateWordSearchLayout(['Straße', 'Äpfel', 'Öl', 'Übung'], { allowDiagonals: true }, 11)
    expect(german.ok).toBe(true)
    if (german.ok) {
      expect(validateWordSearchContent(german)).toBeNull()
      // ß разворачивается в SS при разбиении на клетки
      expect(splitWordSearchCells('Straße')).toEqual(['S', 'T', 'R', 'A', 'S', 'S', 'E'])
    }

    const french = generateWordSearchLayout(['Café', 'Élève', 'Garçon', 'Crème'], { allowDiagonals: true }, 13)
    expect(french.ok).toBe(true)
    if (french.ok) {
      expect(validateWordSearchContent(french)).toBeNull()
      const flat = french.grid.flat()
      expect(flat).toContain('É')
      expect(flat).toContain('È')
      expect(flat).toContain('Ç')
    }
  })

  it('при allowDiagonals: false использует только across и down, а при true размещает и диагонали', () => {
    const words = ['Тигр', 'Слон', 'Зебра', 'Жираф', 'Лев', 'Волк']

    for (const seed of [1, 2, 3, 4, 5]) {
      const straight = generateWordSearchLayout(words, { allowDiagonals: false }, seed)
      expect(straight.ok).toBe(true)
      if (!straight.ok) continue
      expect(straight.allowDiagonals).toBe(false)
      expect(validateWordSearchContent(straight)).toBeNull()
      for (const entry of straight.words) {
        expect(['across', 'down']).toContain(entry.direction)
      }
    }

    const withDiag = generateWordSearchLayout(words, { allowDiagonals: true }, 1)
    expect(withDiag.ok).toBe(true)
    if (!withDiag.ok) return
    expect(withDiag.allowDiagonals).toBe(true)
    expect(validateWordSearchContent(withDiag)).toBeNull()
    expect(withDiag.words.some((w) => w.direction === 'diagDownRight' || w.direction === 'diagUpRight')).toBe(true)
  })

  it('не оставляет случайных дублей загаданных слов в шумовых клетках', () => {
    const words = ['Кот', 'Сон', 'Лес', 'Дом']
    for (const allowDiagonals of [false, true]) {
      for (const seed of [1, 5, 17, 42]) {
        const layout = generateWordSearchLayout(words, { allowDiagonals }, seed)
        expect(layout.ok).toBe(true)
        if (!layout.ok) continue
        expect(countExtraOccurrences(layout)).toBe(0)
      }
    }
  })
})

describe('validateWordSearchContent', () => {
  const base = generateWordSearchLayout(['Кот', 'Лес', 'Дом'], { allowDiagonals: false }, 3)
  if (!base.ok) throw new Error('Base word search layout failed')

  const cloneBase = (): WordSearchLayout => ({
    width: base.width,
    height: base.height,
    allowDiagonals: base.allowDiagonals,
    grid: base.grid.map((row) => [...row]),
    words: base.words.map((w) => ({ ...w })),
  })

  it('принимает валидную сетку', () => {
    expect(validateWordSearchContent(cloneBase())).toBeNull()
  })

  it('отклоняет выход слова за границы сетки', () => {
    const content = cloneBase()
    content.grid[content.height - 1]![content.width - 1] = 'К'
    content.words[0] = { word: 'Кот', row: content.height - 1, col: content.width - 1, direction: 'across' }
    expect(validateWordSearchContent(content)).toBe('Word is out of grid bounds')
  })

  it('отклоняет несовпадение букв в сетке', () => {
    const content = cloneBase()
    const target = content.words[0]!
    const current = content.grid[target.row]![target.col]!
    content.grid[target.row]![target.col] = current === 'Я' ? 'А' : 'Я'
    expect(validateWordSearchContent(content)).toBe('Grid letter does not match word')
  })

  it('отклоняет диагональное слово при allowDiagonals: false', () => {
    const diag = generateWordSearchLayout(['Тигр', 'Слон', 'Зебра', 'Жираф'], { allowDiagonals: true }, 1)
    if (!diag.ok) throw new Error('Diagonal word search layout failed')
    expect(diag.words.some((w) => w.direction === 'diagDownRight' || w.direction === 'diagUpRight')).toBe(true)

    const invalid: WordSearchLayout = {
      width: diag.width,
      height: diag.height,
      allowDiagonals: false,
      grid: diag.grid.map((row) => [...row]),
      words: diag.words.map((w) => ({ ...w })),
    }
    expect(validateWordSearchContent(invalid)).toBe('Diagonal words are not allowed')
  })

  it('отклоняет дубль слов (в том числе без учёта регистра)', () => {
    const content = cloneBase()
    const first = content.words[0]!
    content.words.push({ ...first, word: first.word.toLowerCase() })
    expect(validateWordSearchContent(content)).toBe('Duplicate word')
  })
})
