import { crosswordKey, generateCrosswordLayout, splitCrosswordCells } from '../crossword'
import {
  isLetterChar,
  normalizeMissingLettersAnswer,
  normalizeMissingLettersLine,
  suggestDistractors,
  toCodePoints,
} from '../missing-letters'
import { isShortAnswerMatch, shortAnswerKey } from '../short-answer'
import { generateWordSearchLayout, splitWordSearchCells, wordSearchKey } from '../word-search'
import {
  ANAGRAM_HINT_MAX_LENGTH,
  ANAGRAM_WORD_MAX_LENGTH,
  ANAGRAM_WORD_MIN_LENGTH,
  CROSSWORD_CLUE_MAX_LENGTH,
  CROSSWORD_WORD_MAX_LENGTH,
  CROSSWORD_WORD_MIN_LENGTH,
  FLIP_PAIRS_CARD_TEXT_MAX_LENGTH,
  MATCHING_DEFINITION_MAX_LENGTH,
  MATCHING_TERM_MAX_LENGTH,
  MAX_ANAGRAM_ITEMS,
  MAX_CROSSWORD_WORDS,
  MAX_FLIP_PAIRS,
  MAX_MATCHING_PAIRS,
  MAX_MISSING_LETTERS_TOTAL_GAPS,
  MAX_MISSING_LETTERS_WORDS,
  MAX_QUESTIONS,
  MAX_SHORT_ANSWER_QUESTIONS,
  MAX_SHORT_ANSWER_VARIANTS,
  MAX_WORD_SEARCH_WORDS,
  MIN_ANAGRAM_ITEMS,
  MIN_CROSSWORD_WORDS,
  MIN_FLIP_PAIRS,
  MIN_MATCHING_PAIRS,
  MIN_MISSING_LETTERS_WORDS,
  MIN_QUESTIONS,
  MIN_SHORT_ANSWER_QUESTIONS,
  MIN_WORD_SEARCH_WORDS,
  MISSING_LETTERS_HINT_MAX_LENGTH,
  MISSING_LETTERS_WORD_MAX_LENGTH,
  MISSING_LETTERS_WORD_MIN_LENGTH,
  OPTION_TEXT_MAX_LENGTH,
  QUESTION_TEXT_MAX_LENGTH,
  SHORT_ANSWER_QUESTION_MAX_LENGTH,
  WORD_SEARCH_WORD_MAX_LENGTH,
  WORD_SEARCH_WORD_MIN_LENGTH,
  anagramInputSchema,
  anagramKey,
  crosswordInputSchema,
  fillBlanksInputSchema,
  flipPairsInputSchema,
  flipPairsKey,
  groupSortInputSchema,
  matchingInputSchema,
  matchingKey,
  missingLettersInputSchema,
  missingLettersOptionSchema,
  quizWriteInputSchema,
  shortAnswerInputSchema,
  shortAnswerVariantSchema,
  trueFalseInputSchema,
  wordSearchInputSchema,
  type FillBlanksContent,
  type GroupSortGroup,
  type MissingLettersGap,
  type MissingLettersWordItem,
  type QuizQuestion,
  type ShortAnswerQuestion,
  type TrueFalseItem,
} from '../schemas'
import {
  clipText,
  collectAcceptedAnswers,
  hasAlternativeInBank,
  meetsRetention,
  normalizeInlineText,
  toQuestionAnswers,
  type QuestionAnswers,
} from './extractors'
import { seededShuffle } from './seed'
import type { ActivityBaseSettings, ConvertedActivity, TermEntry } from './types'

const LETTERS_ONLY_RE = /^\p{L}+$/u
const WHITESPACE_RE = /\s/
const MAX_QUIZ_DISTRACTORS = 3
const MIN_WORD_LENGTH_FOR_TWO_GAPS = 6
const MISSING_LETTERS_DISTRACTOR_COUNT = 2
const PREFERRED_VOWELS = new Set([
  'a', 'e', 'i', 'o', 'u', 'y', 'ä', 'ö', 'ü', 'é', 'è', 'ê', 'à', 'ô', 'î', 'û',
  'а', 'е', 'ё', 'и', 'о', 'у', 'ы', 'э', 'ю', 'я',
])

function gradedSettings(settings: ActivityBaseSettings) {
  return {
    title: settings.title,
    showAnswers: settings.showAnswers,
    gradingScale: settings.gradingScale,
    customGradingScale: settings.customGradingScale,
    group: settings.group,
    timer: settings.timer,
    introTheme: settings.introTheme,
  }
}

export function buildQuizFromQuestions(
  settings: ActivityBaseSettings,
  questions: readonly QuizQuestion[],
  sourceCount: number,
  keptCount: number,
): ConvertedActivity | null {
  const sliced = questions.slice(0, MAX_QUESTIONS)
  const parsed = quizWriteInputSchema.safeParse({
    ...gradedSettings(settings),
    shuffleQuestions: settings.shuffleQuestions,
    questions: sliced,
  })
  if (!parsed.success) return null
  return {
    type: 'quiz',
    input: parsed.data,
    keptCount: Math.min(keptCount, sliced.length),
    totalCount: sourceCount,
  }
}

export function buildQuizFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
  random: () => number,
  sourceIsShortAnswer = false,
): ConvertedActivity | null {
  const validEntries = entries.filter(
    (entry) =>
      entry.clue !== '' &&
      entry.clue.length <= QUESTION_TEXT_MAX_LENGTH &&
      entry.term !== '' &&
      entry.term.length <= OPTION_TEXT_MAX_LENGTH,
  )

  const uniqueTerms = new Map<string, string>()
  for (const entry of validEntries) {
    const key = matchingKey(entry.term)
    if (!uniqueTerms.has(key)) uniqueTerms.set(key, entry.term)
  }
  if (uniqueTerms.size < 2) return null

  const answeredQuestions = entries.map(toQuestionAnswers)
  const seenImages = new Set<string>()
  const questions: QuizQuestion[] = []
  for (const entry of validEntries) {
    if (questions.length >= MAX_QUESTIONS) break
    const imageId = entry.imageId !== null && !seenImages.has(entry.imageId) ? entry.imageId : null
    const accepted = collectAcceptedAnswers(answeredQuestions, entry.clue, imageId)
    const acceptedKeys = new Set(accepted.map(matchingKey))
    const distractorPool = [...uniqueTerms.entries()]
      .filter(([key]) => !acceptedKeys.has(key))
      .map(([, term]) => term)
      .filter((term) => !sourceIsShortAnswer || !isShortAnswerMatch(term, accepted))
    if (distractorPool.length === 0) continue

    const distractors = seededShuffle(distractorPool, random).slice(0, MAX_QUIZ_DISTRACTORS)
    const options = seededShuffle(
      [
        { text: entry.term, isCorrect: true, imageId: null },
        ...distractors.map((text) => ({ text, isCorrect: false, imageId: null })),
      ],
      random,
    )

    if (imageId !== null) seenImages.add(imageId)
    questions.push({
      text: entry.clue,
      imageId,
      options,
    })
  }

  if (!meetsRetention(questions.length, sourceCount, MAX_QUESTIONS, MIN_QUESTIONS)) return null
  return buildQuizFromQuestions(settings, questions, sourceCount, questions.length)
}

export function buildMatchingFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
): ConvertedActivity | null {
  const kept: TermEntry[] = []
  const seenTerms = new Set<string>()
  const seenDefinitions = new Set<string>()
  const pairs: Array<{ term: string; definition: string }> = []

  for (const entry of entries) {
    if (pairs.length >= MAX_MATCHING_PAIRS) break
    const term = entry.term.replace(/\s+/g, ' ').trim()
    const definition = entry.clue.replace(/\s+/g, ' ').trim()
    if (term === '' || definition === '') continue
    if (term.length > MATCHING_TERM_MAX_LENGTH || definition.length > MATCHING_DEFINITION_MAX_LENGTH) continue

    const tKey = matchingKey(term)
    const dKey = matchingKey(definition)
    if (seenTerms.has(tKey) || seenDefinitions.has(dKey)) continue

    seenTerms.add(tKey)
    seenDefinitions.add(dKey)
    kept.push(entry)
    pairs.push({ term, definition })
  }

  if (!meetsRetention(pairs.length, sourceCount, MAX_MATCHING_PAIRS, MIN_MATCHING_PAIRS)) return null
  if (hasAlternativeInBank(kept)) return null

  const parsed = matchingInputSchema.safeParse({
    ...gradedSettings(settings),
    pairs,
  })
  if (!parsed.success) return null
  return { type: 'matching', input: parsed.data, keptCount: pairs.length, totalCount: sourceCount }
}

export function buildTrueFalseFromItems(
  settings: ActivityBaseSettings,
  items: readonly TrueFalseItem[],
  sourceCount: number,
): ConvertedActivity | null {
  const parsed = trueFalseInputSchema.safeParse({
    ...gradedSettings(settings),
    shuffleQuestions: settings.shuffleQuestions,
    items,
  })
  if (!parsed.success) return null
  return { type: 'truefalse', input: parsed.data, keptCount: items.length, totalCount: sourceCount }
}

export function buildFillBlanksFromContent(
  settings: ActivityBaseSettings,
  content: FillBlanksContent,
  sourceCount: number,
  keptCount: number,
): ConvertedActivity | null {
  const parsed = fillBlanksInputSchema.safeParse({
    ...gradedSettings(settings),
    segments: content.segments,
    blanks: content.blanks,
  })
  if (!parsed.success) return null
  return { type: 'fillblanks', input: parsed.data, keptCount, totalCount: sourceCount }
}

export function buildGroupSortFromGroups(
  settings: ActivityBaseSettings,
  groups: readonly GroupSortGroup[],
  sourceCount: number,
  keptCount: number,
): ConvertedActivity | null {
  const parsed = groupSortInputSchema.safeParse({
    ...gradedSettings(settings),
    groups,
  })
  if (!parsed.success) return null
  return { type: 'groupsort', input: parsed.data, keptCount, totalCount: sourceCount }
}

export function buildShortAnswerFromQuestions(
  settings: ActivityBaseSettings,
  questions: readonly ShortAnswerQuestion[],
  sourceCount: number,
): ConvertedActivity | null {
  const sliced = questions.slice(0, MAX_SHORT_ANSWER_QUESTIONS)
  const parsed = shortAnswerInputSchema.safeParse({
    ...gradedSettings(settings),
    shuffleQuestions: settings.shuffleQuestions,
    questions: sliced,
  })
  if (!parsed.success) return null
  return { type: 'shortanswer', input: parsed.data, keptCount: sliced.length, totalCount: sourceCount }
}

// null — ответов нет или все верные не помещаются в вопрос: часть верных засчиталась бы как ошибка
function collectShortAnswers(candidates: readonly string[]): string[] | null {
  const answers = new Map<string, string>()
  for (const candidate of candidates) {
    const parsed = shortAnswerVariantSchema.safeParse(candidate)
    const key = parsed.success ? shortAnswerKey(parsed.data) : ''
    if (!parsed.success || key === '') return null
    if (!answers.has(key)) answers.set(key, parsed.data)
  }
  return answers.size === 0 || answers.size > MAX_SHORT_ANSWER_VARIANTS ? null : [...answers.values()]
}

export function buildShortAnswerFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  answeredQuestions: readonly QuestionAnswers[],
  sourceCount: number,
): ConvertedActivity | null {
  const seenQuestions = new Set<string>()
  const seenImages = new Set<string>()
  const questions: ShortAnswerQuestion[] = []

  for (const entry of entries) {
    if (questions.length >= MAX_SHORT_ANSWER_QUESTIONS) break
    if (entry.clue === '' || entry.clue.length > SHORT_ANSWER_QUESTION_MAX_LENGTH) continue

    const questionKey = `${matchingKey(entry.clue)}|${entry.imageId ?? ''}`
    if (seenQuestions.has(questionKey)) continue
    seenQuestions.add(questionKey)

    const imageId = entry.imageId !== null && !seenImages.has(entry.imageId) ? entry.imageId : null
    const answers = collectShortAnswers(collectAcceptedAnswers(answeredQuestions, entry.clue, imageId))
    if (answers === null) continue
    if (imageId !== null) seenImages.add(imageId)

    questions.push({
      text: entry.clue,
      imageId,
      answers,
    })
  }

  if (!meetsRetention(questions.length, sourceCount, MAX_SHORT_ANSWER_QUESTIONS, MIN_SHORT_ANSWER_QUESTIONS)) {
    return null
  }
  return buildShortAnswerFromQuestions(settings, questions, sourceCount)
}

export function buildAnagramFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
): ConvertedActivity | null {
  const seenWords = new Set<string>()
  const items: Array<{ word: string; hint: string }> = []

  for (const entry of entries) {
    if (items.length >= MAX_ANAGRAM_ITEMS) break
    const word = entry.term.normalize('NFC').trim()
    if (word === '' || WHITESPACE_RE.test(word)) continue
    const upperLength = [...word.toUpperCase()].length
    if (upperLength < ANAGRAM_WORD_MIN_LENGTH || upperLength > ANAGRAM_WORD_MAX_LENGTH) continue

    const key = anagramKey(word)
    if (new Set([...key]).size < 2) continue
    if (seenWords.has(key)) continue

    seenWords.add(key)
    items.push({
      word,
      hint: entry.clue === '' ? '' : clipText(entry.clue, ANAGRAM_HINT_MAX_LENGTH),
    })
  }

  if (!meetsRetention(items.length, sourceCount, MAX_ANAGRAM_ITEMS, MIN_ANAGRAM_ITEMS)) return null

  const parsed = anagramInputSchema.safeParse({
    ...gradedSettings(settings),
    shuffleQuestions: settings.shuffleQuestions,
    items,
  })
  if (!parsed.success) return null
  return { type: 'anagram', input: parsed.data, keptCount: items.length, totalCount: sourceCount }
}

export function buildFlipPairsFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
): ConvertedActivity | null {
  const seenImages = new Set<string>()
  const seenTextsWithoutImage = new Set<string>()
  const cards: Array<{ text: string; imageId: string | null }> = []

  for (const entry of entries) {
    if (cards.length >= MAX_FLIP_PAIRS) break
    const rawText = entry.term.replace(/\s+/g, ' ').trim()
    const text = rawText.length <= FLIP_PAIRS_CARD_TEXT_MAX_LENGTH ? rawText : ''
    let imageId: string | null = null
    if (entry.imageId !== null && !seenImages.has(entry.imageId)) {
      imageId = entry.imageId
    }

    if (text === '' && imageId === null) continue
    if (imageId === null) {
      const key = flipPairsKey(text)
      if (key === '' || seenTextsWithoutImage.has(key)) continue
      seenTextsWithoutImage.add(key)
    } else {
      seenImages.add(imageId)
    }

    cards.push({ text, imageId })
  }

  if (!meetsRetention(cards.length, sourceCount, MAX_FLIP_PAIRS, MIN_FLIP_PAIRS)) return null

  // «Memory match» всегда без оценки и показа ответов (ADR-0021)
  const parsed = flipPairsInputSchema.safeParse({
    title: settings.title,
    group: settings.group,
    timer: settings.timer,
    introTheme: settings.introTheme,
    showAnswers: false,
    gradingScale: null,
    cards,
  })
  if (!parsed.success) return null
  return { type: 'flippairs', input: parsed.data, keptCount: cards.length, totalCount: sourceCount }
}

export function buildCrosswordFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
  seed: number,
): ConvertedActivity | null {
  const seenWords = new Set<string>()
  const draftItems: Array<{ word: string; clue: string }> = []

  for (const entry of entries) {
    if (draftItems.length >= MAX_CROSSWORD_WORDS) break
    const word = entry.term.normalize('NFC').trim()
    const clue = entry.clue.replace(/\s+/g, ' ').trim()
    if (word === '' || clue === '' || clue.length > CROSSWORD_CLUE_MAX_LENGTH) continue
    if (!LETTERS_ONLY_RE.test(word)) continue

    const cellsLen = splitCrosswordCells(word).length
    if (cellsLen < CROSSWORD_WORD_MIN_LENGTH || cellsLen > CROSSWORD_WORD_MAX_LENGTH) continue

    const key = crosswordKey(word)
    if (seenWords.has(key)) continue
    seenWords.add(key)
    draftItems.push({ word, clue })
  }

  if (!meetsRetention(draftItems.length, sourceCount, MAX_CROSSWORD_WORDS, MIN_CROSSWORD_WORDS)) return null

  let layout = generateCrosswordLayout(draftItems, seed)
  if (!layout.ok) {
    const unplaced = new Set(layout.unplacedIndexes)
    const reduced = draftItems.filter((_, index) => !unplaced.has(index))
    if (!meetsRetention(reduced.length, sourceCount, MAX_CROSSWORD_WORDS, MIN_CROSSWORD_WORDS)) return null
    layout = generateCrosswordLayout(reduced, seed)
    if (!layout.ok) return null
  }

  const parsed = crosswordInputSchema.safeParse({
    ...gradedSettings(settings),
    content: {
      width: layout.width,
      height: layout.height,
      words: layout.words,
    },
  })
  if (!parsed.success) return null
  return { type: 'crossword', input: parsed.data, keptCount: layout.words.length, totalCount: sourceCount }
}

export function buildWordSearchFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
  seed: number,
): ConvertedActivity | null {
  const seenWords = new Set<string>()
  const words: string[] = []

  for (const entry of entries) {
    if (words.length >= MAX_WORD_SEARCH_WORDS) break
    const word = entry.term.normalize('NFC').trim()
    if (word === '' || !LETTERS_ONLY_RE.test(word)) continue

    const cellsLen = splitWordSearchCells(word).length
    if (cellsLen < WORD_SEARCH_WORD_MIN_LENGTH || cellsLen > WORD_SEARCH_WORD_MAX_LENGTH) continue

    const key = wordSearchKey(word)
    if (seenWords.has(key)) continue
    seenWords.add(key)
    words.push(word)
  }

  if (!meetsRetention(words.length, sourceCount, MAX_WORD_SEARCH_WORDS, MIN_WORD_SEARCH_WORDS)) return null

  let layout = generateWordSearchLayout(words, { allowDiagonals: false }, seed)
  if (!layout.ok) {
    layout = generateWordSearchLayout(words, { allowDiagonals: true }, seed)
    if (!layout.ok) return null
  }

  const parsed = wordSearchInputSchema.safeParse({
    ...gradedSettings(settings),
    content: {
      width: layout.width,
      height: layout.height,
      allowDiagonals: layout.allowDiagonals,
      grid: layout.grid,
      words: layout.words,
    },
  })
  if (!parsed.success) return null
  return { type: 'wordsearch', input: parsed.data, keptCount: layout.words.length, totalCount: sourceCount }
}

function chooseMissingLetterIndices(word: string, random: () => number): number[] {
  const chars = toCodePoints(word)
  // Выделяем непрерывные буквенные подслова (слова через пробел/дефис)
  const runs: number[][] = []
  let current: number[] = []
  chars.forEach((char, index) => {
    if (isLetterChar(char)) {
      current.push(index)
    } else if (current.length > 0) {
      runs.push(current)
      current = []
    }
  })
  if (current.length > 0) runs.push(current)

  const eligibleRuns = runs.filter((run) => run.length >= 2)
  if (eligibleRuns.length === 0) return []

  const totalLetters = runs.reduce((sum, run) => sum + run.length, 0)
  const targetGaps = totalLetters >= MIN_WORD_LENGTH_FOR_TWO_GAPS ? 2 : 1

  // Формируем приоритетный список кандидатов: гласные внутри слова → прочие буквы внутри слова → любые буквы
  const scored: Array<{ index: number; runIndex: number; weight: number }> = []
  eligibleRuns.forEach((run, runIndex) => {
    run.forEach((charIndex, posInRun) => {
      const lower = chars[charIndex]!.toLowerCase()
      const isInterior = posInRun > 0 && posInRun < run.length - 1
      const isVowel = PREFERRED_VOWELS.has(lower)
      const weight = (isInterior ? 4 : 0) + (isVowel ? 2 : 0) + random()
      scored.push({ index: charIndex, runIndex, weight })
    })
  })
  scored.sort((a, b) => b.weight - a.weight)

  const chosen: number[] = []
  const hiddenPerRun = new Map<number, number>()
  for (const candidate of scored) {
    if (chosen.length >= targetGaps) break
    const runLen = eligibleRuns[candidate.runIndex]!.length
    const alreadyHiddenInRun = hiddenPerRun.get(candidate.runIndex) ?? 0
    // В каждом буквенном подслове должна остаться хотя бы 1 видимая буква
    if (alreadyHiddenInRun + 1 >= runLen) continue
    // Не скрываем соседние символы
    if (chosen.some((idx) => Math.abs(idx - candidate.index) <= 1)) continue

    chosen.push(candidate.index)
    hiddenPerRun.set(candidate.runIndex, alreadyHiddenInRun + 1)
  }

  return chosen.sort((a, b) => a - b)
}

export function buildMissingLettersFromEntries(
  settings: ActivityBaseSettings,
  entries: readonly TermEntry[],
  sourceCount: number,
  random: () => number,
): ConvertedActivity | null {
  const seenImages = new Set<string>()
  const draftItems: Array<{
    word: string
    hint: string
    imageId: string | null
    gapsWithChoices: MissingLettersGap[]
    gapsKeyboard: MissingLettersGap[]
  }> = []
  let totalGaps = 0
  let allGapsHaveDistractors = true

  for (const entry of entries) {
    if (draftItems.length >= MAX_MISSING_LETTERS_WORDS) break
    const word = normalizeMissingLettersLine(entry.term)
    const chars = toCodePoints(word)
    if (chars.length < MISSING_LETTERS_WORD_MIN_LENGTH || chars.length > MISSING_LETTERS_WORD_MAX_LENGTH) continue

    const chosenIndices = chooseMissingLetterIndices(word, random)
    if (chosenIndices.length === 0) continue
    if (totalGaps + chosenIndices.length > MAX_MISSING_LETTERS_TOTAL_GAPS) break

    const gapsWithChoices: MissingLettersGap[] = []
    const gapsKeyboard: MissingLettersGap[] = []
    for (const idx of chosenIndices) {
      const hiddenChar = chars[idx]!
      const answerKey = normalizeMissingLettersAnswer(hiddenChar)
      const distractors = suggestDistractors(hiddenChar, MISSING_LETTERS_DISTRACTOR_COUNT).filter((opt) => {
        const parsedOpt = missingLettersOptionSchema.safeParse(opt)
        return parsedOpt.success && normalizeMissingLettersAnswer(parsedOpt.data) !== answerKey
      })
      if (distractors.length === 0) allGapsHaveDistractors = false
      gapsWithChoices.push({ start: idx, end: idx + 1, distractors })
      gapsKeyboard.push({ start: idx, end: idx + 1, distractors: [] })
    }

    let imageId: string | null = null
    if (entry.imageId !== null && !seenImages.has(entry.imageId)) {
      seenImages.add(entry.imageId)
      imageId = entry.imageId
    }

    const hint = entry.clue === '' ? '' : clipText(normalizeInlineText(entry.clue), MISSING_LETTERS_HINT_MAX_LENGTH)
    draftItems.push({ word, hint, imageId, gapsWithChoices, gapsKeyboard })
    totalGaps += chosenIndices.length
  }

  if (!meetsRetention(draftItems.length, sourceCount, MAX_MISSING_LETTERS_WORDS, MIN_MISSING_LETTERS_WORDS)) {
    return null
  }

  const answerMode = allGapsHaveDistractors ? 'choices' : 'keyboard'
  const items: MissingLettersWordItem[] = draftItems.map((item) => ({
    word: item.word,
    hint: item.hint,
    imageId: item.imageId,
    gaps: answerMode === 'choices' ? item.gapsWithChoices : item.gapsKeyboard,
  }))

  const parsed = missingLettersInputSchema.safeParse({
    ...gradedSettings(settings),
    shuffleQuestions: settings.shuffleQuestions,
    content: {
      format: 'words',
      answerMode,
      items,
    },
  })
  if (!parsed.success) return null
  return { type: 'missingletters', input: parsed.data, keptCount: items.length, totalCount: sourceCount }
}
