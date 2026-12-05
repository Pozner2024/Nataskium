import { crosswordCellKey, splitCrosswordCells } from './normalize'

export const CROSSWORD_DIRECTIONS = ['across', 'down'] as const
export type CrosswordDirection = (typeof CROSSWORD_DIRECTIONS)[number]

export const MAX_CROSSWORD_GRID_SIZE = 32

export type CrosswordDraftItem = {
  word: string
  clue: string
}

export type CrosswordPlacedWord = {
  word: string
  clue: string
  row: number
  col: number
  direction: CrosswordDirection
}

export type CrosswordLayoutResult =
  | {
      ok: true
      width: number
      height: number
      words: CrosswordPlacedWord[]
      intersections: number
    }
  | {
      ok: false
      unplacedIndexes: number[]
    }

const PRNG_MOD = 2147483647
const PRNG_MUL = 16807
const GENERATION_ATTEMPTS = 16

function createSeededRandom(seed: number): () => number {
  let state = Math.abs(Math.trunc(seed)) % (PRNG_MOD - 1)
  if (state <= 0) state = 1
  return () => {
    state = (state * PRNG_MUL) % PRNG_MOD
    return (state - 1) / (PRNG_MOD - 1)
  }
}

const cellId = (row: number, col: number): string => `${row},${col}`

function stepOf(direction: CrosswordDirection): [number, number] {
  return direction === 'across' ? [0, 1] : [1, 0]
}

// Номера слов определяются сверху вниз, слева направо; слова с одной стартовой клеткой делят номер
export function assignCrosswordNumbers<T extends { row: number; col: number }>(
  words: readonly T[],
): Array<T & { number: number }> {
  const starts = new Map<string, { row: number; col: number }>()
  for (const w of words) {
    starts.set(cellId(w.row, w.col), { row: w.row, col: w.col })
  }
  const ordered = [...starts.values()].sort((a, b) => a.row - b.row || a.col - b.col)
  const numberByStart = new Map<string, number>()
  ordered.forEach((pos, idx) => {
    numberByStart.set(cellId(pos.row, pos.col), idx + 1)
  })
  return words.map((w) => ({
    ...w,
    number: numberByStart.get(cellId(w.row, w.col)) ?? 1,
  }))
}

type CellOccupancy = {
  key: string
  acrossIndex?: number
  downIndex?: number
}

export function validateCrosswordLayout(layout: {
  width: number
  height: number
  words: readonly CrosswordPlacedWord[]
}): string | null {
  const { width, height, words } = layout
  if (width < 2 || height < 2 || width > MAX_CROSSWORD_GRID_SIZE || height > MAX_CROSSWORD_GRID_SIZE) {
    return 'Grid size is out of bounds'
  }
  if (words.length === 0) return 'Crossword has no words'

  const grid = new Map<string, CellOccupancy>()
  let minRow = Infinity
  let minCol = Infinity
  let maxRow = -Infinity
  let maxCol = -Infinity

  for (let index = 0; index < words.length; index++) {
    const entry = words[index]!
    const cells = splitCrosswordCells(entry.word)
    const [dr, dc] = stepOf(entry.direction)

    for (let i = 0; i < cells.length; i++) {
      const r = entry.row + dr * i
      const c = entry.col + dc * i
      if (r < 0 || c < 0 || r >= height || c >= width) return 'Word is out of grid bounds'
      minRow = Math.min(minRow, r)
      minCol = Math.min(minCol, c)
      maxRow = Math.max(maxRow, r)
      maxCol = Math.max(maxCol, c)

      const key = crosswordCellKey(cells[i]!)
      const id = cellId(r, c)
      const existing = grid.get(id)
      if (existing === undefined) {
        grid.set(id, entry.direction === 'across' ? { key, acrossIndex: index } : { key, downIndex: index })
        continue
      }
      if (existing.key !== key) return 'Intersecting letters do not match'
      if (entry.direction === 'across') {
        if (existing.acrossIndex !== undefined) return 'Words overlap in the same direction'
        existing.acrossIndex = index
      } else {
        if (existing.downIndex !== undefined) return 'Words overlap in the same direction'
        existing.downIndex = index
      }
    }
  }

  if (minRow !== 0 || minCol !== 0 || maxRow + 1 !== height || maxCol + 1 !== width) {
    return 'Grid dimensions must tightly fit placed words'
  }

  // Проверка смежности: без слипания вдоль оси и без параллельного прилипания без пересечения
  for (const entry of words) {
    const cells = splitCrosswordCells(entry.word)
    const [dr, dc] = stepOf(entry.direction)
    const [pr, pc] = entry.direction === 'across' ? [1, 0] : [0, 1]

    if (grid.has(cellId(entry.row - dr, entry.col - dc))) return 'Adjacent words touch inline'
    if (grid.has(cellId(entry.row + dr * cells.length, entry.col + dc * cells.length))) {
      return 'Adjacent words touch inline'
    }

    for (let i = 0; i < cells.length; i++) {
      const r = entry.row + dr * i
      const c = entry.col + dc * i
      const cell = grid.get(cellId(r, c))!
      const isIntersection = cell.acrossIndex !== undefined && cell.downIndex !== undefined
      if (isIntersection) continue
      if (grid.has(cellId(r - pr, c - pc)) || grid.has(cellId(r + pr, c + pc))) {
        return 'Words touch without intersecting'
      }
    }
  }

  // Проверка 100% связности графа слов по пересечениям
  const adj: number[][] = Array.from({ length: words.length }, () => [])
  for (const cell of grid.values()) {
    if (cell.acrossIndex !== undefined && cell.downIndex !== undefined) {
      adj[cell.acrossIndex]!.push(cell.downIndex)
      adj[cell.downIndex]!.push(cell.acrossIndex)
    }
  }
  const visited = new Set<number>([0])
  const queue = [0]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const next of adj[current]!) {
      if (!visited.has(next)) {
        visited.add(next)
        queue.push(next)
      }
    }
  }
  if (visited.size !== words.length) return 'Words must form a connected crossword'

  return null
}

type PreparedWord = {
  originalIndex: number
  word: string
  clue: string
  keys: string[]
}

type CandidatePlacement = {
  row: number
  col: number
  direction: CrosswordDirection
  intersections: number
  width: number
  height: number
  score: number
}

type DraftGrid = {
  cells: Map<string, CellOccupancy>
  placed: Array<{ wordIndex: number; row: number; col: number; direction: CrosswordDirection }>
  minRow: number
  maxRow: number
  minCol: number
  maxCol: number
  intersections: number
}

function canPlace(
  grid: DraftGrid,
  keys: readonly string[],
  row: number,
  col: number,
  direction: CrosswordDirection,
): number | null {
  const [dr, dc] = stepOf(direction)
  const [pr, pc] = direction === 'across' ? [1, 0] : [0, 1]

  if (grid.cells.has(cellId(row - dr, col - dc))) return null
  if (grid.cells.has(cellId(row + dr * keys.length, col + dc * keys.length))) return null

  let intersections = 0
  for (let i = 0; i < keys.length; i++) {
    const r = row + dr * i
    const c = col + dc * i
    const existing = grid.cells.get(cellId(r, c))

    if (existing !== undefined) {
      if (existing.key !== keys[i]) return null
      if (direction === 'across' && existing.acrossIndex !== undefined) return null
      if (direction === 'down' && existing.downIndex !== undefined) return null
      intersections++
      continue
    }

    if (grid.cells.has(cellId(r - pr, c - pc)) || grid.cells.has(cellId(r + pr, c + pc))) {
      return null
    }
  }

  return intersections
}

function placeWord(
  grid: DraftGrid,
  wordIndex: number,
  keys: readonly string[],
  row: number,
  col: number,
  direction: CrosswordDirection,
  intersections: number,
): void {
  const [dr, dc] = stepOf(direction)
  for (let i = 0; i < keys.length; i++) {
    const r = row + dr * i
    const c = col + dc * i
    const id = cellId(r, c)
    const existing = grid.cells.get(id)
    if (existing === undefined) {
      grid.cells.set(id, direction === 'across' ? { key: keys[i]!, acrossIndex: wordIndex } : { key: keys[i]!, downIndex: wordIndex })
    } else if (direction === 'across') {
      existing.acrossIndex = wordIndex
    } else {
      existing.downIndex = wordIndex
    }
    grid.minRow = Math.min(grid.minRow, r)
    grid.maxRow = Math.max(grid.maxRow, r)
    grid.minCol = Math.min(grid.minCol, c)
    grid.maxCol = Math.max(grid.maxCol, c)
  }
  grid.placed.push({ wordIndex, row, col, direction })
  grid.intersections += intersections
}

function findCandidates(grid: DraftGrid, keys: readonly string[], rng: () => number): CandidatePlacement[] {
  const seen = new Set<string>()
  const candidates: CandidatePlacement[] = []

  for (const [id, cell] of grid.cells.entries()) {
    const parts = id.split(',')
    const cellRow = Number(parts[0])
    const cellCol = Number(parts[1])

    for (let i = 0; i < keys.length; i++) {
      if (keys[i] !== cell.key) continue
      for (const direction of CROSSWORD_DIRECTIONS) {
        if (direction === 'across' && cell.acrossIndex !== undefined) continue
        if (direction === 'down' && cell.downIndex !== undefined) continue
        const [dr, dc] = stepOf(direction)
        const startRow = cellRow - dr * i
        const startCol = cellCol - dc * i
        const sig = `${startRow},${startCol},${direction}`
        if (seen.has(sig)) continue
        seen.add(sig)

        const endRow = startRow + dr * (keys.length - 1)
        const endCol = startCol + dc * (keys.length - 1)
        const nextMinRow = Math.min(grid.minRow, startRow, endRow)
        const nextMaxRow = Math.max(grid.maxRow, startRow, endRow)
        const nextMinCol = Math.min(grid.minCol, startCol, endCol)
        const nextMaxCol = Math.max(grid.maxCol, startCol, endCol)
        const width = nextMaxCol - nextMinCol + 1
        const height = nextMaxRow - nextMinRow + 1
        if (width > MAX_CROSSWORD_GRID_SIZE || height > MAX_CROSSWORD_GRID_SIZE) continue

        const intersections = canPlace(grid, keys, startRow, startCol, direction)
        if (intersections === null || intersections === 0) continue

        const area = width * height
        const aspectPenalty = Math.abs(width - height) * 3
        const jitter = rng() * 6
        const score = intersections * 40 - area - aspectPenalty + jitter
        candidates.push({ row: startRow, col: startCol, direction, intersections, width, height, score })
      }
    }
  }

  return candidates.sort((a, b) => b.score - a.score)
}

function runAttempt(prepared: readonly PreparedWord[], seed: number): DraftGrid {
  const rng = createSeededRandom(seed)
  // Сортируем по длине с небольшим разбросом от seed, чтобы «Пересобрать сетку» давало разные формы
  const order = [...prepared].sort((a, b) => b.keys.length - a.keys.length + (rng() - 0.5) * 4)

  const grid: DraftGrid = {
    cells: new Map(),
    placed: [],
    minRow: 0,
    maxRow: 0,
    minCol: 0,
    maxCol: 0,
    intersections: 0,
  }

  const first = order[0]
  if (first === undefined) return grid
  const firstDir: CrosswordDirection = rng() < 0.5 ? 'across' : 'down'
  placeWord(grid, first.originalIndex, first.keys, 0, 0, firstDir, 0)

  let remaining = order.slice(1)
  let progressed = true
  while (remaining.length > 0 && progressed) {
    progressed = false
    const nextRemaining: PreparedWord[] = []
    for (const item of remaining) {
      const candidates = findCandidates(grid, item.keys, rng)
      if (candidates.length === 0) {
        nextRemaining.push(item)
        continue
      }
      // Берём один из топ-2 кандидатов для разнообразия раскладок при разных seed
      const pickIndex = candidates.length > 1 && rng() < 0.25 ? 1 : 0
      const chosen = candidates[pickIndex]!
      placeWord(grid, item.originalIndex, item.keys, chosen.row, chosen.col, chosen.direction, chosen.intersections)
      progressed = true
    }
    remaining = nextRemaining
  }

  return grid
}

function gridQuality(grid: DraftGrid): number {
  const width = grid.maxCol - grid.minCol + 1
  const height = grid.maxRow - grid.minRow + 1
  return grid.placed.length * 100_000 + grid.intersections * 500 - Math.max(width, height) * 30 - width * height
}

export function generateCrosswordLayout(
  items: readonly CrosswordDraftItem[],
  seed = 1,
): CrosswordLayoutResult {
  const prepared: PreparedWord[] = items.map((item, originalIndex) => ({
    originalIndex,
    word: item.word.normalize('NFC').trim(),
    clue: item.clue.trim(),
    keys: splitCrosswordCells(item.word).map(crosswordCellKey),
  }))

  let best: DraftGrid | null = null
  for (let attempt = 0; attempt < GENERATION_ATTEMPTS; attempt++) {
    const candidate = runAttempt(prepared, seed * 97 + attempt * 31 + 7)
    if (best === null || gridQuality(candidate) > gridQuality(best)) {
      best = candidate
    }
  }

  if (best === null || best.placed.length < prepared.length) {
    const placedSet = new Set(best?.placed.map((p) => p.wordIndex) ?? [])
    const unplacedIndexes = prepared.filter((p) => !placedSet.has(p.originalIndex)).map((p) => p.originalIndex)
    return { ok: false, unplacedIndexes }
  }

  const width = best.maxCol - best.minCol + 1
  const height = best.maxRow - best.minRow + 1
  const placedByIndex = new Map(best.placed.map((p) => [p.wordIndex, p]))

  const words: CrosswordPlacedWord[] = prepared.map((item) => {
    const p = placedByIndex.get(item.originalIndex)!
    return {
      word: item.word,
      clue: item.clue,
      row: p.row - best.minRow,
      col: p.col - best.minCol,
      direction: p.direction,
    }
  })

  return {
    ok: true,
    width,
    height,
    words,
    intersections: best.intersections,
  }
}
