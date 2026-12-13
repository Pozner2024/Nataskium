export interface GapSpan {
  start: number
  end: number
}

const LETTER_CHAR_RE = /^\p{L}$/u

export function isLetterChar(ch: string): boolean {
  return LETTER_CHAR_RE.test(ch)
}

export function toCodePoints(text: string): string[] {
  return [...text.normalize('NFC')]
}

export function normalizeMissingLettersLine(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ')
}

export function normalizeMissingLettersMultiline(text: string): string {
  return text.normalize('NFC').replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' ').trim()
}

// Нормализует текст и точно переносит индексы пропусков (буквы при нормализации не удаляются)
export function normalizeTextWithGaps<T extends GapSpan>(
  rawText: string,
  gaps: readonly T[],
  mode: 'line' | 'multiline',
): { text: string; gaps: T[] } {
  const nfc = rawText.normalize('NFC')
  const chars = [...nfc]
  const outChars: string[] = []
  const indexMap = new Array<number>(chars.length).fill(-1)

  if (mode === 'line') {
    let prevWasSpace = true
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]!
      if (/\s/.test(ch)) {
        if (!prevWasSpace) {
          indexMap[i] = outChars.length
          outChars.push(' ')
          prevWasSpace = true
        }
      } else {
        indexMap[i] = outChars.length
        outChars.push(ch)
        prevWasSpace = false
      }
    }
    while (outChars.length > 0 && outChars[outChars.length - 1] === ' ') {
      outChars.pop()
    }
  } else {
    // Преобразуем \r\n → \n и [\t\r] → ' ', затем обрезаем ведущие/хвостовые пробелы с сохранением карты индексов
    const temp: { ch: string; orig: number }[] = []
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]!
      if (ch === '\r' && chars[i + 1] === '\n') continue
      temp.push({ ch: ch === '\t' || ch === '\r' ? ' ' : ch, orig: i })
    }
    let start = 0
    while (start < temp.length && /\s/.test(temp[start]!.ch)) start++
    let end = temp.length
    while (end > start && /\s/.test(temp[end - 1]!.ch)) end--
    for (let j = start; j < end; j++) {
      indexMap[temp[j]!.orig] = outChars.length
      outChars.push(temp[j]!.ch)
    }
  }

  const text = outChars.join('')
  if (gaps.length === 0) return { text, gaps: [] }

  const remapped: T[] = []
  for (const gap of gaps) {
    const first = gap.start >= 0 && gap.start < indexMap.length ? indexMap[gap.start]! : -1
    const last = gap.end - 1 >= 0 && gap.end - 1 < indexMap.length ? indexMap[gap.end - 1]! : -1
    if (first === -1 || last === -1 || first > last) {
      remapped.push(gap)
    } else {
      remapped.push({ ...gap, start: first, end: last + 1 })
    }
  }
  return { text, gaps: remapped }
}

// Строгое сравнение для орфографии: регистр и пробелы по краям не влияют,
// но ё !== е, диакритика (é !== e, ä !== a) и ß !== ss различаются.
export function normalizeMissingLettersAnswer(raw: string): string {
  return raw.normalize('NFC').trim().toLowerCase()
}

export function isMissingLettersMatch(studentAnswer: string, expectedAnswer: string): boolean {
  const student = normalizeMissingLettersAnswer(studentAnswer)
  const expected = normalizeMissingLettersAnswer(expectedAnswer)
  return student.length > 0 && student === expected
}

export function splitByGaps(text: string, gaps: readonly GapSpan[]): string[] {
  const chars = toCodePoints(text)
  const segments: string[] = []
  let cursor = 0
  for (const gap of gaps) {
    segments.push(chars.slice(cursor, gap.start).join(''))
    cursor = gap.end
  }
  segments.push(chars.slice(cursor).join(''))
  return segments
}

export function extractGapAnswers(text: string, gaps: readonly GapSpan[]): string[] {
  const chars = toCodePoints(text)
  return gaps.map((gap) => chars.slice(gap.start, gap.end).join(''))
}

export function mergeLetterIndicesToGaps(selectedIndices: Iterable<number>): GapSpan[] {
  const sorted = [...new Set(selectedIndices)].filter((index) => Number.isInteger(index) && index >= 0).sort((a, b) => a - b)
  const gaps: GapSpan[] = []
  for (const index of sorted) {
    const prev = gaps[gaps.length - 1]
    if (prev && prev.end === index) {
      prev.end = index + 1
    } else {
      gaps.push({ start: index, end: index + 1 })
    }
  }
  return gaps
}

export function expandGapsToLetterIndices(gaps: readonly GapSpan[]): number[] {
  const indices: number[] = []
  for (const gap of gaps) {
    for (let i = gap.start; i < gap.end; i++) {
      indices.push(i)
    }
  }
  return indices
}

export function remapGapsOnTextEdit<T extends GapSpan>(oldText: string, newText: string, oldGaps: readonly T[]): T[] {
  if (oldGaps.length === 0) return []
  const oldChars = toCodePoints(oldText)
  const newChars = toCodePoints(newText)

  let prefix = 0
  const minLength = Math.min(oldChars.length, newChars.length)
  while (prefix < minLength && oldChars[prefix] === newChars[prefix]) {
    prefix++
  }

  let suffix = 0
  while (
    suffix < minLength - prefix &&
    oldChars[oldChars.length - 1 - suffix] === newChars[newChars.length - 1 - suffix]
  ) {
    suffix++
  }

  const oldEditEnd = oldChars.length - suffix
  const delta = newChars.length - oldChars.length
  const next: T[] = []

  for (const gap of oldGaps) {
    let start = gap.start
    let end = gap.end
    if (end <= prefix) {
      // Полностью до изменённого участка — остаётся на месте
    } else if (start >= oldEditEnd) {
      start += delta
      end += delta
    } else {
      // Пересекается с изменённым участком — сбрасываем
      continue
    }

    if (start < 0 || end > newChars.length || start >= end) continue
    const allLetters = newChars.slice(start, end).every(isLetterChar)
    if (!allLetters) continue

    const prev = next[next.length - 1]
    if (prev && prev.end >= start) continue

    next.push({ ...gap, start, end })
  }

  return next
}
