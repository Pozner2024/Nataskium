import { detectWordSearchAlphabet } from './alphabet'
import { splitWordSearchCells, wordSearchCellKey, wordSearchKey } from './normalize'

export const WORD_SEARCH_STRAIGHT_DIRECTIONS = ['across', 'down'] as const
export const WORD_SEARCH_DIRECTIONS = ['across', 'down', 'diagDownRight', 'diagUpRight'] as const
export type WordSearchDirection = (typeof WORD_SEARCH_DIRECTIONS)[number]

export const MIN_WORD_SEARCH_GRID_SIZE = 6
export const MAX_WORD_SEARCH_GRID_SIZE = 12

export type WordSearchPlacedWord = {
  word: string
  row: number
  col: number
  direction: WordSearchDirection
}

export type WordSearchLayout = {
  width: number
  height: number
  allowDiagonals: boolean
  grid: string[][]
  words: WordSearchPlacedWord[]
}

export type WordSearchLayoutResult =
  | ({ ok: true } & WordSearchLayout)
  | { ok: false; unplacedIndexes: number[] }

export type WordSearchLayoutOptions = {
  allowDiagonals: boolean
}

const PRNG_MOD = 2147483647
const PRNG_MUL = 16807
const GENERATION_ATTEMPTS = 16
const TOP_CANDIDATE_POOL = 4
const SEED_PRIME_BASE = 997
const SEED_PRIME_SIZE = 31
const SEED_PRIME_ATTEMPT = 17
const AREA_FILL_FACTOR = 1.8
const INTERSECTION_BONUS = 3
const DIRECTION_BALANCE_BONUS = 1.5
const NOISE_CLEANUP_PASSES = 6

function createSeededRandom(seed: number): () => number {
  let state = Math.abs(Math.trunc(seed)) % (PRNG_MOD - 1)
  if (state <= 0) state = 1
  return () => {
    state = (state * PRNG_MUL) % PRNG_MOD
    return (state - 1) / (PRNG_MOD - 1)
  }
}

export function wordSearchStepOf(direction: WordSearchDirection): [number, number] {
  switch (direction) {
    case 'across':
      return [0, 1]
    case 'down':
      return [1, 0]
    case 'diagDownRight':
      return [1, 1]
    case 'diagUpRight':
      return [-1, 1]
  }
}

export function wordSearchEndCell(placed: WordSearchPlacedWord): { row: number; col: number } {
  const len = splitWordSearchCells(placed.word).length
  const [dr, dc] = wordSearchStepOf(placed.direction)
  return {
    row: placed.row + dr * (len - 1),
    col: placed.col + dc * (len - 1),
  }
}

function isStraightDirection(direction: WordSearchDirection): boolean {
  return direction === 'across' || direction === 'down'
}

function segmentSignature(r1: number, c1: number, r2: number, c2: number): string {
  if (r1 < r2 || (r1 === r2 && c1 <= c2)) {
    return `${r1},${c1}:${r2},${c2}`
  }
  return `${r2},${c2}:${r1},${c1}`
}

type CellState = {
  letter: string
  directions: Set<WordSearchDirection>
}

type CandidatePlacement = {
  row: number
  col: number
  direction: WordSearchDirection
  score: number
}

function tryPlaceAll(
  items: ReadonlyArray<{ originalIndex: number; word: string; cells: string[] }>,
  size: number,
  directions: readonly WordSearchDirection[],
  rand: () => number,
): { placed: Map<number, WordSearchPlacedWord>; cells: Array<Array<CellState | null>> } | null {
  const board: Array<Array<CellState | null>> = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null),
  )
  const placed = new Map<number, WordSearchPlacedWord>()
  const usedSegments = new Set<string>()
  const dirCounts = new Map<WordSearchDirection, number>(directions.map((d) => [d, 0]))

  const order = items
    .map((item) => ({ item, tieBreaker: rand() }))
    .sort((a, b) => b.item.cells.length - a.item.cells.length || a.tieBreaker - b.tieBreaker)
    .map(({ item }) => item)

  for (const item of order) {
    const candidates: CandidatePlacement[] = []
    const len = item.cells.length

    for (const direction of directions) {
      const [dr, dc] = wordSearchStepOf(direction)
      const minRow = dr < 0 ? len - 1 : 0
      const maxRow = dr > 0 ? size - len : size - 1
      const minCol = dc < 0 ? len - 1 : 0
      const maxCol = dc > 0 ? size - len : size - 1

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const endR = r + dr * (len - 1)
          const endC = c + dc * (len - 1)
          const sig = segmentSignature(r, c, endR, endC)
          if (usedSegments.has(sig)) continue

          let valid = true
          let intersections = 0

          for (let i = 0; i < len; i++) {
            const cr = r + dr * i
            const cc = c + dc * i
            const existing = board[cr]![cc]
            if (existing === null || existing === undefined) continue
            // На пересечении нужна одна и та же буква, даже если при проверке ответа Е и Ё равнозначны.
            if (existing.letter !== item.cells[i] || existing.directions.has(direction)) {
              valid = false
              break
            }
            intersections += 1
          }

          if (!valid) continue

          const minDirCount = Math.min(...dirCounts.values())
          const dirCount = dirCounts.get(direction) ?? 0
          const balanceBonus = dirCount === minDirCount ? DIRECTION_BALANCE_BONUS : 0
          const score = intersections * INTERSECTION_BONUS + balanceBonus + rand()
          candidates.push({ row: r, col: c, direction, score })
        }
      }
    }

    if (candidates.length === 0) return null

    candidates.sort((a, b) => b.score - a.score)
    const topPool = Math.min(candidates.length, TOP_CANDIDATE_POOL)
    const chosen = candidates[Math.floor(rand() * topPool)]!
    const [dr, dc] = wordSearchStepOf(chosen.direction)

    for (let i = 0; i < len; i++) {
      const cr = chosen.row + dr * i
      const cc = chosen.col + dc * i
      const existing = board[cr]![cc]
      if (existing === null || existing === undefined) {
        board[cr]![cc] = {
          letter: item.cells[i]!,
          directions: new Set([chosen.direction]),
        }
      } else {
        existing.directions.add(chosen.direction)
      }
    }

    const endR = chosen.row + dr * (len - 1)
    const endC = chosen.col + dc * (len - 1)
    usedSegments.add(segmentSignature(chosen.row, chosen.col, endR, endC))
    dirCounts.set(chosen.direction, (dirCounts.get(chosen.direction) ?? 0) + 1)
    placed.set(item.originalIndex, {
      word: item.word,
      row: chosen.row,
      col: chosen.col,
      direction: chosen.direction,
    })
  }

  return { placed, cells: board }
}

function removeAccidentalWordDuplicates(
  grid: string[][],
  isFixed: boolean[][],
  placedWords: readonly WordSearchPlacedWord[],
  directions: readonly WordSearchDirection[],
  alphabet: readonly string[],
  rand: () => number,
): void {
  const height = grid.length
  const width = grid[0]?.length ?? 0
  if (alphabet.length < 2) return

  const realSegments = new Set(
    placedWords.map((w) => {
      const end = wordSearchEndCell(w)
      return segmentSignature(w.row, w.col, end.row, end.col)
    }),
  )

  const targetKeys = placedWords.map((w) => splitWordSearchCells(w.word).map(wordSearchCellKey))
  const scanSteps: Array<[number, number]> = []
  for (const dir of directions) {
    const [dr, dc] = wordSearchStepOf(dir)
    scanSteps.push([dr, dc], [-dr, -dc])
  }

  for (let pass = 0; pass < NOISE_CLEANUP_PASSES; pass++) {
    let changed = false

    for (const keys of targetKeys) {
      const len = keys.length
      for (const [dr, dc] of scanSteps) {
        for (let r = 0; r < height; r++) {
          const endR = r + dr * (len - 1)
          if (endR < 0 || endR >= height) continue

          for (let c = 0; c < width; c++) {
            const endC = c + dc * (len - 1)
            if (endC < 0 || endC >= width) continue

            const sig = segmentSignature(r, c, endR, endC)
            if (realSegments.has(sig)) continue

            let matches = true
            let mutableCell: { r: number; c: number } | null = null
            for (let i = 0; i < len; i++) {
              const cr = r + dr * i
              const cc = c + dc * i
              if (wordSearchCellKey(grid[cr]![cc]!) !== keys[i]) {
                matches = false
                break
              }
              if (!isFixed[cr]![cc]) {
                mutableCell = { r: cr, c: cc }
              }
            }

            if (!matches || mutableCell === null) continue

            const currentKey = wordSearchCellKey(grid[mutableCell.r]![mutableCell.c]!)
            const alternatives = alphabet.filter((ch) => wordSearchCellKey(ch) !== currentKey)
            if (alternatives.length > 0) {
              grid[mutableCell.r]![mutableCell.c] = alternatives[Math.floor(rand() * alternatives.length)]!
              changed = true
            }
          }
        }
      }
    }

    if (!changed) break
  }
}

export function generateWordSearchLayout(
  rawWords: readonly string[],
  options: WordSearchLayoutOptions,
  seed = 1,
): WordSearchLayoutResult {
  const items = rawWords.map((raw, originalIndex) => {
    const trimmed = raw.trim()
    const cells = splitWordSearchCells(trimmed)
    return {
      originalIndex,
      word: trimmed,
      cells,
    }
  })

  const tooLong = items
    .filter((item) => item.cells.length === 0 || item.cells.length > MAX_WORD_SEARCH_GRID_SIZE)
    .map((item) => item.originalIndex)

  if (items.length === 0 || tooLong.length > 0) {
    return { ok: false, unplacedIndexes: tooLong.length > 0 ? tooLong : [0] }
  }

  const seenKeys = new Set<string>()
  const duplicateIndexes: number[] = []
  for (const item of items) {
    const key = wordSearchKey(item.word)
    if (seenKeys.has(key)) duplicateIndexes.push(item.originalIndex)
    else seenKeys.add(key)
  }
  if (duplicateIndexes.length > 0) {
    return { ok: false, unplacedIndexes: duplicateIndexes }
  }

  const directions: readonly WordSearchDirection[] = options.allowDiagonals
    ? WORD_SEARCH_DIRECTIONS
    : WORD_SEARCH_STRAIGHT_DIRECTIONS

  const maxLen = Math.max(...items.map((item) => item.cells.length))
  const totalChars = items.reduce((sum, item) => sum + item.cells.length, 0)
  const startSize = Math.min(
    MAX_WORD_SEARCH_GRID_SIZE,
    Math.max(MIN_WORD_SEARCH_GRID_SIZE, maxLen, Math.ceil(Math.sqrt(totalChars * AREA_FILL_FACTOR))),
  )

  const alphabet = detectWordSearchAlphabet(items.map((item) => item.word))

  for (let size = startSize; size <= MAX_WORD_SEARCH_GRID_SIZE; size++) {
    for (let attempt = 0; attempt < GENERATION_ATTEMPTS; attempt++) {
      const rand = createSeededRandom(seed * SEED_PRIME_BASE + size * SEED_PRIME_SIZE + attempt * SEED_PRIME_ATTEMPT + 1)
      const result = tryPlaceAll(items, size, directions, rand)
      if (result === null) continue

      const isFixed: boolean[][] = Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (_, c) => result.cells[r]![c] !== null),
      )
      const grid: string[][] = Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (_, c) => {
          const placedCell = result.cells[r]![c]
          if (placedCell !== null && placedCell !== undefined) return placedCell.letter
          return alphabet[Math.floor(rand() * alphabet.length)]!
        }),
      )

      const orderedWords = items.map((item) => result.placed.get(item.originalIndex)!)
      removeAccidentalWordDuplicates(grid, isFixed, orderedWords, directions, alphabet, rand)

      return {
        ok: true,
        width: size,
        height: size,
        allowDiagonals: options.allowDiagonals,
        grid,
        words: orderedWords,
      }
    }
  }

  return {
    ok: false,
    unplacedIndexes: items.map((item) => item.originalIndex),
  }
}

export function validateWordSearchContent(content: WordSearchLayout): string | null {
  const { width, height, allowDiagonals, grid, words } = content
  if (
    width < MIN_WORD_SEARCH_GRID_SIZE ||
    height < MIN_WORD_SEARCH_GRID_SIZE ||
    width > MAX_WORD_SEARCH_GRID_SIZE ||
    height > MAX_WORD_SEARCH_GRID_SIZE
  ) {
    return 'Grid size is out of bounds'
  }
  if (grid.length !== height) return 'Grid height mismatch'
  for (const row of grid) {
    if (row.length !== width) return 'Grid width mismatch'
    for (const cell of row) {
      if (splitWordSearchCells(cell).length !== 1) return 'Grid cell must contain a single letter'
    }
  }
  if (words.length === 0) return 'Word search has no words'

  const seenWords = new Set<string>()
  const seenSegments = new Set<string>()

  for (const entry of words) {
    if (!allowDiagonals && !isStraightDirection(entry.direction)) {
      return 'Diagonal words are not allowed'
    }
    const key = wordSearchKey(entry.word)
    if (seenWords.has(key)) return 'Duplicate word'
    seenWords.add(key)

    const cells = splitWordSearchCells(entry.word)
    if (cells.length === 0) return 'Empty word'

    const [dr, dc] = wordSearchStepOf(entry.direction)
    for (let i = 0; i < cells.length; i++) {
      const r = entry.row + dr * i
      const c = entry.col + dc * i
      if (r < 0 || c < 0 || r >= height || c >= width) return 'Word is out of grid bounds'
      if (wordSearchCellKey(grid[r]![c]!) !== wordSearchCellKey(cells[i]!)) {
        return 'Grid letter does not match word'
      }
    }

    const end = wordSearchEndCell(entry)
    const sig = segmentSignature(entry.row, entry.col, end.row, end.col)
    if (seenSegments.has(sig)) return 'Duplicate word segment'
    seenSegments.add(sig)
  }

  return null
}
