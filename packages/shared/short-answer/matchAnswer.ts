const SHORT_WORD_MAX_LENGTH = 4
const MEDIUM_WORD_MAX_LENGTH = 8
const MEDIUM_WORD_MAX_TYPOS = 1
const LONG_WORD_MAX_TYPOS = 2

const LETTER_HYPHEN_PATTERN = /(?<=\p{L})[-‐‑–—]+(?=\p{L})/gu
const LEADING_PUNCTUATION_PATTERN = /^\p{P}+/u
const TRAILING_PUNCTUATION_PATTERN = /\p{P}+$/u
const DIGIT_PATTERN = /\p{N}/u
const SYMBOLIC_ANSWER_PATTERN = /[\p{N}\p{S}#%&*/\\_^@]/u
const FACTORIAL_TOKEN_PATTERN = /^(?:\p{L}|\([^()]+\))!+$/u
const SYMBOLIC_TERM_TOKEN_PATTERN = /^(?:\p{L}|\([^()]+\))!*$/u
const SYMBOLIC_MINUS_PATTERN = /(?:^|[^\p{L}])-|-(?:[^\p{L}]|$)|^\p{L}(?:\s*-\s*\p{L})+$/u
const FUNCTION_NOTATION_PATTERN = /\p{L}\([^)]*\)/u

function isFactorialNotation(normalized: string): boolean {
  const tokens = normalized.split(' ')
  return tokens.some((token) => FACTORIAL_TOKEN_PATTERN.test(token)) &&
    tokens.every((token) => SYMBOLIC_TERM_TOKEN_PATTERN.test(token))
}

function symbolicAnswerKey(normalized: string): string | null {
  if (
    !SYMBOLIC_ANSWER_PATTERN.test(normalized) &&
    !isFactorialNotation(normalized) &&
    !SYMBOLIC_MINUS_PATTERN.test(normalized) &&
    !FUNCTION_NOTATION_PATTERN.test(normalized)
  ) return null
  return normalized
}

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
  return token.replace(TRAILING_PUNCTUATION_PATTERN, '').replace(LEADING_PUNCTUATION_PATTERN, '')
}

export function tokenizeShortAnswer(raw: string): string[] {
  const normalized = normalizeShortAnswer(raw)
  const symbolicKey = symbolicAnswerKey(normalized)
  return symbolicKey === null ? tokenizeWords(normalized) : [symbolicKey]
}

function tokenizeWords(normalized: string): string[] {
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
  const normalized = normalizeShortAnswer(studentInput)
  const studentKey = symbolicAnswerKey(normalized)
  const studentTokens = studentKey === null ? tokenizeWords(normalized) : [studentKey]
  if (studentTokens.length === 0) return false
  return acceptedAnswers.some((accepted) => {
    const acceptedNormalized = normalizeShortAnswer(accepted)
    const acceptedKey = symbolicAnswerKey(acceptedNormalized)
    if (studentKey !== null || acceptedKey !== null) return studentKey === acceptedKey
    return matchesTokenList(studentTokens, tokenizeWords(acceptedNormalized))
  })
}
