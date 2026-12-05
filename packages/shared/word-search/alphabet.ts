import { splitWordSearchCells } from './normalize'

const CYRILLIC_ALPHABET = [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЫЭЮЯ']
const LATIN_ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

const CYRILLIC_RE = /\p{Script=Cyrillic}/u
const LATIN_RE = /\p{Script=Latin}/u

// Подбирает алфавит для шумовых букв по письменности загаданных слов,
// сохраняя встреченные диакритические символы (ä, ö, ü, é, ç и т.п.).
export function detectWordSearchAlphabet(words: readonly string[]): string[] {
  let cyrillicCount = 0
  let latinCount = 0
  const extras = new Set<string>()
  const allLetters = new Set<string>()

  for (const word of words) {
    for (const ch of splitWordSearchCells(word)) {
      allLetters.add(ch)
      if (CYRILLIC_RE.test(ch)) {
        cyrillicCount += 1
        if (!CYRILLIC_ALPHABET.includes(ch)) extras.add(ch)
      } else if (LATIN_RE.test(ch)) {
        latinCount += 1
        if (!LATIN_ALPHABET.includes(ch)) extras.add(ch)
      }
    }
  }

  if (cyrillicCount > 0 && cyrillicCount >= latinCount) {
    return [...CYRILLIC_ALPHABET, ...extras]
  }
  if (latinCount > 0) {
    return [...LATIN_ALPHABET, ...extras]
  }
  return allLetters.size > 0 ? [...allLetters] : LATIN_ALPHABET
}
