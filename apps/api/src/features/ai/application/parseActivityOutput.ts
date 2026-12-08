import { crosswordKey, generateCrosswordLayout } from '@nataskium/shared/crossword'
import { shortAnswerKey } from '@nataskium/shared/short-answer'
import { generateWordSearchLayout, wordSearchKey } from '@nataskium/shared/word-search'
import {
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  FLIP_PAIRS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  MATCHING_ACTIVITY,
  MAX_GROUP_SORT_GROUPS,
  MAX_GROUP_SORT_ITEMS_PER_GROUP,
  MAX_SHORT_ANSWER_VARIANTS,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  aiGenerateResponseSchema,
  anagramKey,
  comboBlockSchema,
  crosswordDraftItemSchema,
  fillBlankKey,
  flipPairsKey,
  groupSortKey,
  matchingKey,
  rankOrderKey,
  shortAnswerVariantSchema,
  wordSearchWordTextSchema,
  type AiGenerateInput,
  type AiGenerateResponse,
  type ComboBlock,
  type ComboBlockKind,
} from '@nataskium/shared/schemas'
import { parseQuizOutput } from './parseQuizOutput'
import { extractJsonRecord } from './promptHelpers'

export type ActivityParseResult = { ok: true; data: AiGenerateResponse } | { ok: false }

const BLANK_PATTERN = /\[([^[\]\r\n]+)\]/g
const STRAY_BRACKET_PATTERN = /[[\]]/

function parseMatchingOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.pairs)) return { ok: false }

  const seenTerms = new Set<string>()
  const seenDefinitions = new Set<string>()
  const uniquePairs: unknown[] = []

  for (const item of record.pairs) {
    if (uniquePairs.length >= requestedCount) break
    if (typeof item !== 'object' || item === null) continue
    const pair = item as Record<string, unknown>
    if (typeof pair.term !== 'string' || typeof pair.definition !== 'string') continue
    const termKey = matchingKey(pair.term)
    const defKey = matchingKey(pair.definition)
    if (termKey === '' || defKey === '' || seenTerms.has(termKey) || seenDefinitions.has(defKey)) continue
    seenTerms.add(termKey)
    seenDefinitions.add(defKey)
    uniquePairs.push({ term: pair.term, definition: pair.definition })
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: MATCHING_ACTIVITY,
    title: record.title,
    pairs: uniquePairs,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function parseTrueFalseOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.items)) return { ok: false }

  const seen = new Set<string>()
  const uniqueItems: unknown[] = []

  for (const entry of record.items) {
    if (uniqueItems.length >= requestedCount) break
    if (typeof entry !== 'object' || entry === null) continue
    const item = entry as Record<string, unknown>
    if (typeof item.statement !== 'string' || typeof item.answer !== 'boolean') continue
    const key = matchingKey(item.statement)
    if (key === '' || seen.has(key)) continue
    seen.add(key)
    uniqueItems.push({ statement: item.statement, answer: item.answer })
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: TRUE_FALSE_ACTIVITY,
    title: record.title,
    items: uniqueItems,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function splitBracketedText(text: string, maxBlanks: number): { segments: string[]; blanks: string[] } {
  const segments: string[] = []
  const blanks: string[] = []
  const seen = new Set<string>()
  let cursor = 0
  let currentSegment = ''

  for (const match of text.matchAll(BLANK_PATTERN)) {
    const matchIndex = match.index ?? 0
    const rawWord = match[1] ?? ''
    const trimmedWord = rawWord.trim()
    const key = fillBlankKey(trimmedWord)

    currentSegment += text.slice(cursor, matchIndex)
    cursor = matchIndex + match[0].length

    // Дубликат или сверх requestedCount — разворачиваем обратно в обычный текст вместо сбоя
    if (key === '' || seen.has(key) || blanks.length >= maxBlanks) {
      currentSegment += trimmedWord
      continue
    }

    seen.add(key)
    segments.push(currentSegment)
    blanks.push(trimmedWord)
    currentSegment = ''
  }

  currentSegment += text.slice(cursor)
  segments.push(currentSegment)
  return { segments, blanks }
}

function parseFillBlanksOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || typeof record.text !== 'string') return { ok: false }

  const content = splitBracketedText(record.text, requestedCount)
  if (content.segments.some((segment) => STRAY_BRACKET_PATTERN.test(segment))) {
    return { ok: false }
  }
  const validated = aiGenerateResponseSchema.safeParse({
    kind: FILL_BLANKS_ACTIVITY,
    title: record.title,
    content,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function parseGroupSortOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.groups)) return { ok: false }

  const seenGroups = new Set<string>()
  const seenItems = new Set<string>()
  const groups: Array<{ name: string; items: string[] }> = []

  for (const entry of record.groups) {
    if (groups.length >= MAX_GROUP_SORT_GROUPS) break
    if (typeof entry !== 'object' || entry === null) continue
    const group = entry as Record<string, unknown>
    if (typeof group.name !== 'string' || !Array.isArray(group.items)) continue

    const nameKey = groupSortKey(group.name)
    if (nameKey === '' || seenGroups.has(nameKey)) continue

    const items: string[] = []
    for (const rawItem of group.items) {
      if (items.length >= MAX_GROUP_SORT_ITEMS_PER_GROUP) break
      if (typeof rawItem !== 'string') continue
      const itemKey = groupSortKey(rawItem)
      if (itemKey === '' || seenItems.has(itemKey)) continue
      seenItems.add(itemKey)
      items.push(rawItem)
    }

    if (items.length === 0) continue
    seenGroups.add(nameKey)
    groups.push({ name: group.name, items })
  }

  let totalItems = groups.reduce((sum, group) => sum + group.items.length, 0)
  while (totalItems > requestedCount) {
    let largestIndex = -1
    let largestSize = 1
    groups.forEach((group, index) => {
      if (group.items.length > largestSize) {
        largestSize = group.items.length
        largestIndex = index
      }
    })
    if (largestIndex === -1) break
    groups[largestIndex]?.items.pop()
    totalItems -= 1
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: GROUP_SORT_ACTIVITY,
    title: record.title,
    groups,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function parseAnagramOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.items)) return { ok: false }

  const seen = new Set<string>()
  const uniqueItems: Array<{ word: string; hint: string }> = []

  for (const entry of record.items) {
    if (uniqueItems.length >= requestedCount) break
    if (typeof entry !== 'object' || entry === null) continue
    const item = entry as Record<string, unknown>
    if (typeof item.word !== 'string') continue
    const trimmedWord = item.word.trim()
    if (trimmedWord === '' || /\s/.test(trimmedWord)) continue
    const key = anagramKey(trimmedWord)
    if (new Set([...key]).size < 2 || seen.has(key)) continue
    seen.add(key)
    const hint = typeof item.hint === 'string' ? item.hint.trim() : ''
    uniqueItems.push({ word: trimmedWord, hint })
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: ANAGRAM_ACTIVITY,
    title: record.title,
    items: uniqueItems,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function parseFlipPairsOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.cards)) return { ok: false }

  const seen = new Set<string>()
  const uniqueCards: Array<{ text: string; imageId: null }> = []

  for (const entry of record.cards) {
    if (uniqueCards.length >= requestedCount) break
    const rawText =
      typeof entry === 'string'
        ? entry
        : typeof entry === 'object' && entry !== null && typeof (entry as Record<string, unknown>).text === 'string'
          ? ((entry as Record<string, unknown>).text as string)
          : null
    if (rawText === null) continue
    const trimmed = rawText.trim()
    const key = flipPairsKey(trimmed)
    if (key === '' || seen.has(key)) continue
    seen.add(key)
    uniqueCards.push({ text: trimmed, imageId: null })
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: FLIP_PAIRS_ACTIVITY,
    title: record.title,
    cards: uniqueCards,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function parseCrosswordOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.items)) return { ok: false }

  const seen = new Set<string>()
  const uniqueItems: Array<{ word: string; clue: string }> = []

  for (const entry of record.items) {
    if (uniqueItems.length >= requestedCount) break
    const parsedItem = crosswordDraftItemSchema.safeParse(entry)
    if (!parsedItem.success) continue
    const key = crosswordKey(parsedItem.data.word)
    if (seen.has(key)) continue
    seen.add(key)
    uniqueItems.push(parsedItem.data)
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: CROSSWORD_ACTIVITY,
    title: record.title,
    items: uniqueItems,
  })
  if (!validated.success || validated.data.kind !== CROSSWORD_ACTIVITY) return { ok: false }
  if (!generateCrosswordLayout(validated.data.items, 1).ok) return { ok: false }
  return { ok: true, data: validated.data }
}

function parseWordSearchOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.words)) return { ok: false }

  const seen = new Set<string>()
  const uniqueWords: string[] = []

  for (const entry of record.words) {
    if (uniqueWords.length >= requestedCount) break
    const parsedWord = wordSearchWordTextSchema.safeParse(entry)
    if (!parsedWord.success) continue
    const key = wordSearchKey(parsedWord.data)
    if (seen.has(key)) continue
    seen.add(key)
    uniqueWords.push(parsedWord.data)
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: WORD_SEARCH_ACTIVITY,
    title: record.title,
    words: uniqueWords,
  })
  if (!validated.success || validated.data.kind !== WORD_SEARCH_ACTIVITY) return { ok: false }
  if (!generateWordSearchLayout(validated.data.words, { allowDiagonals: false }, 1).ok) return { ok: false }
  return { ok: true, data: validated.data }
}

function parseRankOrderOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.items)) return { ok: false }

  const seen = new Set<string>()
  const uniqueItems: Array<{ text: string; imageId: null }> = []

  for (const entry of record.items) {
    if (uniqueItems.length >= requestedCount) break
    const rawText =
      typeof entry === 'string'
        ? entry
        : typeof entry === 'object' && entry !== null && typeof (entry as Record<string, unknown>).text === 'string'
          ? ((entry as Record<string, unknown>).text as string)
          : null
    if (rawText === null) continue
    const trimmed = rawText.trim()
    const key = rankOrderKey(trimmed)
    if (key === '' || seen.has(key)) continue
    seen.add(key)
    uniqueItems.push({ text: trimmed, imageId: null })
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: RANK_ORDER_ACTIVITY,
    title: record.title,
    prompt: typeof record.prompt === 'string' ? record.prompt : '',
    startLabel: typeof record.startLabel === 'string' ? record.startLabel : '',
    endLabel: typeof record.endLabel === 'string' ? record.endLabel : '',
    items: uniqueItems,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function parseShortAnswerOutput(raw: string, requestedCount: number): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.questions)) return { ok: false }

  const seenQuestions = new Set<string>()
  const questions: Array<{ text: string; imageId: null; answers: string[] }> = []

  for (const entry of record.questions) {
    if (questions.length >= requestedCount) break
    if (typeof entry !== 'object' || entry === null) continue
    const item = entry as Record<string, unknown>
    if (typeof item.text !== 'string') continue
    const text = item.text.trim()
    const questionKey = shortAnswerKey(text)
    if (text === '' || questionKey === '' || seenQuestions.has(questionKey)) continue

    const rawAnswers = Array.isArray(item.answers)
      ? item.answers
      : typeof item.answer === 'string'
        ? [item.answer]
        : []
    const seenKeys = new Set<string>()
    const answers: string[] = []
    for (const candidate of rawAnswers) {
      if (answers.length >= MAX_SHORT_ANSWER_VARIANTS) break
      const parsedAnswer = shortAnswerVariantSchema.safeParse(candidate)
      if (!parsedAnswer.success) continue
      const key = shortAnswerKey(parsedAnswer.data)
      if (key === '' || seenKeys.has(key)) continue
      seenKeys.add(key)
      answers.push(parsedAnswer.data)
    }
    if (answers.length === 0) continue
    seenQuestions.add(questionKey)
    questions.push({ text, imageId: null, answers })
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: SHORT_ANSWER_ACTIVITY,
    title: record.title,
    questions,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

function stripAiComboBlockImages(block: ComboBlock): ComboBlock {
  if (block.kind === 'quiz') {
    return {
      kind: 'quiz',
      question: {
        ...block.question,
        imageId: null,
        options: block.question.options.map((option) => ({ ...option, imageId: null })),
      },
    }
  }
  if (block.kind === 'shortanswer') {
    return {
      kind: 'shortanswer',
      question: { ...block.question, imageId: null },
    }
  }
  return block
}

function parseComboOutput(
  raw: string,
  requestedCount: number,
  allowedKinds: readonly ComboBlockKind[],
): ActivityParseResult {
  const record = extractJsonRecord(raw)
  if (record === null || !Array.isArray(record.blocks)) return { ok: false }

  const allowed = new Set<ComboBlockKind>(allowedKinds)
  const blocks: ComboBlock[] = []

  for (const entry of record.blocks) {
    if (blocks.length >= requestedCount) break
    if (typeof entry !== 'object' || entry === null) continue
    const candidate = entry as Record<string, unknown>
    if (typeof candidate.kind !== 'string' || !allowed.has(candidate.kind as ComboBlockKind)) continue
    const parsed = comboBlockSchema.safeParse(candidate)
    if (!parsed.success) continue
    blocks.push(stripAiComboBlockImages(parsed.data))
  }

  const validated = aiGenerateResponseSchema.safeParse({
    kind: COMBO_ACTIVITY,
    title: record.title,
    blocks,
  })
  return validated.success ? { ok: true, data: validated.data } : { ok: false }
}

export function parseActivityOutput(raw: string, input: AiGenerateInput): ActivityParseResult {
  if (input.kind === QUIZ_ACTIVITY) return parseQuizOutput(raw, input.count)
  if (input.kind === MATCHING_ACTIVITY) return parseMatchingOutput(raw, input.count)
  if (input.kind === TRUE_FALSE_ACTIVITY) return parseTrueFalseOutput(raw, input.count)
  if (input.kind === FILL_BLANKS_ACTIVITY) return parseFillBlanksOutput(raw, input.count)
  if (input.kind === GROUP_SORT_ACTIVITY) return parseGroupSortOutput(raw, input.count)
  if (input.kind === FLIP_PAIRS_ACTIVITY) return parseFlipPairsOutput(raw, input.count)
  if (input.kind === CROSSWORD_ACTIVITY) return parseCrosswordOutput(raw, input.count)
  if (input.kind === WORD_SEARCH_ACTIVITY) return parseWordSearchOutput(raw, input.count)
  if (input.kind === RANK_ORDER_ACTIVITY) return parseRankOrderOutput(raw, input.count)
  if (input.kind === SHORT_ANSWER_ACTIVITY) return parseShortAnswerOutput(raw, input.count)
  if (input.kind === COMBO_ACTIVITY) return parseComboOutput(raw, input.count, input.blockKinds)
  return parseAnagramOutput(raw, input.count)
}
