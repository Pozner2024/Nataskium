const SHORT_WORD_MAX_LENGTH = 4
const MEDIUM_WORD_MAX_LENGTH = 8
const MEDIUM_WORD_MAX_TYPOS = 1
const LONG_WORD_MAX_TYPOS = 2

const LETTER_HYPHEN_PATTERN = /(?<=\p{L})[-‐‑–—]+(?=\p{L})/gu
const LEADING_PUNCTUATION_PATTERN = /^[\p{P}\p{S}]+/u
const TRAILING_PUNCTUATION_PATTERN = /[\p{P}\p{S}]+$/u
const LEADING_NEGATIVE_NUMBER_PATTERN = /^-\p{N}/u
const DIGIT_PATTERN = /\p{N}/u

export function normalizeShortAnswer(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[’‘ʼ]/g, "'")
    .replace(/−/g, '-')
    .replace(/\s+/g, ' ')
}

function stripEdgePunctuation(token: string): string {
  const withoutTrailing = token.replace(TRAILING_PUNCTUATION_PATTERN, '')
  if (LEADING_NEGATIVE_NUMBER_PATTERN.test(withoutTrailing)) {
    return withoutTrailing
  }
  return withoutTrailing.replace(LEADING_PUNCTUATION_PATTERN, '')
}

export function tokenizeShortAnswer(raw: string): string[] {
  const normalized = normalizeShortAnswer(raw)
  if (normalized === '') return []
  return normalized
    .replace(LETTER_HYPHEN_PATTERN, ' ')
    .split(' ')
    .map(stripEdgePunctuation)
    .filter((token) => token !== '')
}

export function shortAnswerKey(raw: string): string {
  return tokenizeShortAnswer(raw).join(' ')
}

// Optimal String Alignment (Дамерау-Левенштейн) по Unicode code points
export function damerauLevenshtein(a: string, b: string): number {
  const left = [...a]
  const right = [...b]
  const rows = left.length
  const cols = right.length
  if (rows === 0) return cols
  if (cols === 0) return rows

  const matrix: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0))
  for (let i = 0; i <= rows; i += 1) matrix[i]![0] = i
  for (let j = 0; j <= cols; j += 1) matrix[0]![j] = j

  for (let i = 1; i <= rows; i += 1) {
    for (let j = 1; j <= cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      let best = Math.min(matrix[i - 1]![j]! + 1, matrix[i]![j - 1]! + 1, matrix[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        best = Math.min(best, matrix[i - 2]![j - 2]! + 1)
      }
      matrix[i]![j] = best
    }
  }
  return matrix[rows]![cols]!
}

export function maxTyposForWord(word: string): number {
  if (DIGIT_PATTERN.test(word)) return 0
  const length = [...word].length
  if (length <= SHORT_WORD_MAX_LENGTH) return 0
  if (length <= MEDIUM_WORD_MAX_LENGTH) return MEDIUM_WORD_MAX_TYPOS
  return LONG_WORD_MAX_TYPOS
}

function matchesTokenList(studentTokens: readonly string[], expectedTokens: readonly string[]): boolean {
  if (expectedTokens.length === 0 || studentTokens.length !== expectedTokens.length) return false
  return expectedTokens.every((expectedToken, index) => {
    const studentToken = studentTokens[index]!
    const maxTypos = maxTyposForWord(expectedToken)
    if (maxTypos === 0) return studentToken === expectedToken
    return damerauLevenshtein(studentToken, expectedToken) <= maxTypos
  })
}

export function isShortAnswerMatch(studentInput: string, acceptedAnswers: readonly string[]): boolean {
  const studentTokens = tokenizeShortAnswer(studentInput)
  if (studentTokens.length === 0) return false
  return acceptedAnswers.some((accepted) => matchesTokenList(studentTokens, tokenizeShortAnswer(accepted)))
}
