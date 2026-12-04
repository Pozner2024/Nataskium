import type { PlayShuffle } from '../types'

const MAX_SHUFFLE_ATTEMPTS = 5

function isSameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((char, index) => char === b[index])
}

// Перемешивает буквы слова в верхнем регистре так, чтобы порядок отличался от исходного
export function scrambleWord(word: string, shuffle: PlayShuffle): string[] {
  const letters = [...word.normalize('NFC').toUpperCase()]
  if (letters.length < 2) return letters

  for (let attempt = 0; attempt < MAX_SHUFFLE_ATTEMPTS; attempt++) {
    const candidate = shuffle(letters)
    if (!isSameOrder(candidate, letters)) return candidate
  }

  // Детерминированный запасной обмен двух различающихся букв (если shuffle вернул исходный порядок)
  const fallback = [...letters]
  const diffIndex = fallback.findIndex((char) => char !== fallback[0])
  if (diffIndex > 0) {
    const first = fallback[0]!
    fallback[0] = fallback[diffIndex]!
    fallback[diffIndex] = first
  }
  return fallback
}
