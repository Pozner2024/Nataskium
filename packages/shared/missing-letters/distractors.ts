import { normalizeMissingLettersAnswer, toCodePoints } from './normalize'

const DEFAULT_DISTRACTOR_COUNT = 2
const MAX_DISTRACTOR_CODE_POINTS = 4
const CYRILLIC_RE = /\p{Script=Cyrillic}/u

const CONFUSABLES: Readonly<Record<string, readonly string[]>> = {
  // Русские орфограммы (буквосочетания)
  нн: ['н', 'мм'],
  тся: ['ться', 'ца'],
  ться: ['тся', 'ца'],
  жи: ['жы', 'же'],
  ши: ['шы', 'ше'],
  ча: ['чя', 'че'],
  ща: ['щя', 'ще'],
  чу: ['чю', 'чо'],
  щу: ['щю', 'що'],
  чк: ['чьк', 'чт'],
  чн: ['чьн', 'шн'],
  при: ['пре', 'про'],
  пре: ['при', 'про'],
  рас: ['раз', 'рос'],
  раз: ['рас', 'роз'],
  бес: ['без', 'бис'],
  без: ['бес', 'биз'],
  стн: ['сн', 'сдн'],
  здн: ['зн', 'сн'],
  сс: ['с', 'з'],
  лл: ['л', 'ль'],
  мм: ['м', 'н'],
  пп: ['п', 'б'],
  тт: ['т', 'д'],
  кк: ['к', 'г'],
  жж: ['ж', 'зж'],

  // Русские одиночные буквы
  о: ['а', 'е', 'ё'],
  а: ['о', 'я', 'е'],
  е: ['и', 'я', 'ё'],
  и: ['е', 'ы', 'я'],
  я: ['е', 'и', 'а'],
  ё: ['е', 'о', 'ю'],
  ы: ['и', 'е', 'а'],
  у: ['ю', 'о', 'а'],
  ю: ['у', 'я', 'ё'],
  э: ['е', 'а', 'о'],
  б: ['п', 'в'],
  п: ['б', 'ф'],
  в: ['ф', 'б'],
  ф: ['в', 'п'],
  г: ['к', 'х'],
  к: ['г', 'х'],
  д: ['т', 'з'],
  т: ['д', 'ц'],
  ж: ['ш', 'з'],
  ш: ['ж', 'щ'],
  з: ['с', 'ж'],
  с: ['з', 'ц'],
  щ: ['ш', 'ч'],
  ч: ['щ', 'ц'],
  ц: ['с', 'т'],
  х: ['к', 'г'],
  л: ['ль', 'н'],
  н: ['нн', 'м'],
  м: ['н', 'мм'],
  р: ['л', 'рр'],
  й: ['и', 'ь'],
  ь: ['ъ', 'и'],
  ъ: ['ь', 'й'],

  // EN / DE / FR буквосочетания
  ie: ['ei', 'ee'],
  ei: ['ie', 'ai'],
  eu: ['äu', 'au'],
  äu: ['eu', 'au'],
  ss: ['ß', 's'],
  ß: ['ss', 's'],
  ck: ['k', 'kk'],
  tz: ['z', 'ts'],
  ch: ['sch', 'sh'],
  sch: ['ch', 'sh'],
  ph: ['f', 'v'],
  th: ['t', 'f'],
  gh: ['g', 'h'],
  ea: ['ee', 'ie'],
  ee: ['ea', 'ie'],
  ou: ['ow', 'oo'],
  ow: ['ou', 'o'],
  ai: ['ay', 'ei'],
  au: ['eau', 'ou'],
  eau: ['au', 'eu'],
  oi: ['oy', 'ou'],
  tion: ['sion', 'cion'],
  sion: ['tion', 'ssion'],
  ll: ['l', 'r'],
  tt: ['t', 'd'],
  pp: ['p', 'b'],
  rr: ['r', 'l'],
  mm: ['m', 'n'],
  nn: ['n', 'm'],
  dd: ['d', 't'],
  ff: ['f', 'v'],
  cc: ['c', 'k'],
  gg: ['g', 'k'],

  // Латиница и диакритика (EN / DE / FR)
  a: ['e', 'o', 'u'],
  e: ['i', 'a', 'o'],
  i: ['e', 'y', 'a'],
  o: ['u', 'a', 'e'],
  u: ['o', 'e', 'i'],
  y: ['i', 'e', 'u'],
  c: ['k', 's'],
  k: ['c', 'g'],
  s: ['z', 'c'],
  z: ['s', 'c'],
  f: ['v', 'ph'],
  v: ['f', 'w'],
  w: ['v', 'u'],
  b: ['p', 'd'],
  p: ['b', 't'],
  d: ['t', 'b'],
  t: ['d', 'p'],
  g: ['k', 'j'],
  j: ['g', 'y'],
  m: ['n', 'mm'],
  n: ['m', 'nn'],
  l: ['r', 'll'],
  r: ['l', 'rr'],
  h: ['g', 'j'],
  q: ['k', 'c'],
  x: ['s', 'ks'],
  ä: ['e', 'a'],
  ö: ['o', 'e'],
  ü: ['u', 'i'],
  é: ['è', 'e'],
  è: ['é', 'ê'],
  ê: ['è', 'e'],
  à: ['a', 'â'],
  â: ['a', 'à'],
  ç: ['s', 'c'],
  ô: ['o', 'au'],
  ù: ['u', 'û'],
  û: ['u', 'ù'],
  î: ['i', 'ï'],
  ï: ['i', 'î'],
  œ: ['oe', 'e'],
}

const CYRILLIC_FALLBACK = ['о', 'а', 'е', 'и', 'н', 'с'] as const
const LATIN_FALLBACK = ['a', 'e', 'i', 'o', 'n', 's'] as const

function matchCase(candidate: string, original: string): string {
  const origChars = toCodePoints(original)
  const candChars = toCodePoints(candidate)
  if (origChars.length === 0 || candChars.length === 0) return candidate

  const isAllUpper =
    original === original.toUpperCase() && original !== original.toLowerCase()
  if (isAllUpper) return candidate.toUpperCase()

  const firstOrig = origChars[0] ?? ''
  const isCapitalized = firstOrig === firstOrig.toUpperCase() && firstOrig !== firstOrig.toLowerCase()
  if (isCapitalized) {
    return (candChars[0] ?? '').toUpperCase() + candChars.slice(1).join('')
  }

  return candidate
}

function deriveMultiCharCandidates(lower: string): string[] {
  const chars = toCodePoints(lower)
  if (chars.length <= 1) return []
  const derived: string[] = []

  // Замена первой буквы на её орфографическую пару
  const first = chars[0]
  if (first && CONFUSABLES[first]) {
    for (const alt of CONFUSABLES[first]) {
      derived.push(alt + chars.slice(1).join(''))
    }
  }

  // Перестановка пары букв (например, «ei» ↔ «ie»)
  if (chars.length === 2 && chars[0] !== chars[1]) {
    derived.push(`${chars[1]}${chars[0]}`)
  }

  // Сжатие удвоенной буквы («мм» → «м»)
  if (chars.length === 2 && chars[0] === chars[1]) {
    derived.push(chars[0]!)
  }

  return derived
}

export function suggestDistractors(target: string, count = DEFAULT_DISTRACTOR_COUNT): string[] {
  const normalizedTarget = normalizeMissingLettersAnswer(target)
  if (normalizedTarget.length === 0 || count <= 0) return []

  const rawCandidates: string[] = []
  const direct = CONFUSABLES[normalizedTarget]
  if (direct) rawCandidates.push(...direct)
  rawCandidates.push(...deriveMultiCharCandidates(normalizedTarget))

  const fallback = CYRILLIC_RE.test(normalizedTarget) ? CYRILLIC_FALLBACK : LATIN_FALLBACK
  rawCandidates.push(...fallback)

  const seen = new Set<string>([normalizedTarget])
  const result: string[] = []

  for (const raw of rawCandidates) {
    if (result.length >= count) break
    const matched = matchCase(raw, target)
    const key = normalizeMissingLettersAnswer(matched)
    if (key.length === 0 || seen.has(key)) continue
    if (toCodePoints(matched).length > MAX_DISTRACTOR_CODE_POINTS) continue
    seen.add(key)
    result.push(matched)
  }

  return result
}
