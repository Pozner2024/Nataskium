import type { ActivityKind, CompatibleTemplateInfo } from '../schemas'
import {
  buildAnagramFromEntries,
  buildCrosswordFromEntries,
  buildFillBlanksFromContent,
  buildFlipPairsFromEntries,
  buildGroupSortFromGroups,
  buildMatchingFromEntries,
  buildMissingLettersFromEntries,
  buildQuizFromEntries,
  buildQuizFromQuestions,
  buildShortAnswerFromEntries,
  buildShortAnswerFromQuestions,
  buildTrueFalseFromItems,
  buildWordSearchFromEntries,
} from './builders'
import {
  countSourceItems,
  extractFillBlanksFromEntries,
  extractGroupSortFromQuiz,
  extractQuestionAnswers,
  extractQuizFromCombo,
  extractQuizFromGroupSort,
  extractShortAnswerFromGroupSort,
  extractTermEntries,
  extractTrueFalseFromCombo,
} from './extractors'
import { createMulberry32, hashSeed } from './seed'
import type { CompatibleTemplatesResult, ConvertedActivity, ParsedActivity } from './types'

const CANDIDATE_TARGETS: Readonly<Record<ActivityKind, readonly ActivityKind[]>> = {
  quiz: ['matching', 'shortanswer', 'fillblanks', 'groupsort', 'anagram', 'crossword', 'wordsearch', 'missingletters', 'flippairs'],
  matching: ['quiz', 'shortanswer', 'anagram', 'crossword', 'wordsearch', 'missingletters', 'flippairs'],
  truefalse: [],
  fillblanks: ['quiz', 'shortanswer', 'anagram', 'wordsearch', 'missingletters', 'flippairs'],
  groupsort: ['quiz', 'shortanswer', 'anagram', 'wordsearch', 'missingletters', 'flippairs'],
  anagram: ['quiz', 'matching', 'shortanswer', 'crossword', 'wordsearch', 'missingletters', 'flippairs'],
  flippairs: ['anagram', 'wordsearch', 'missingletters'],
  crossword: ['quiz', 'matching', 'shortanswer', 'anagram', 'wordsearch', 'missingletters', 'flippairs'],
  wordsearch: ['anagram', 'missingletters', 'flippairs'],
  rankorder: ['anagram', 'wordsearch', 'missingletters', 'flippairs'],
  shortanswer: ['quiz', 'matching', 'fillblanks', 'anagram', 'crossword', 'wordsearch', 'missingletters', 'flippairs'],
  missingletters: ['quiz', 'matching', 'shortanswer', 'anagram', 'crossword', 'wordsearch', 'flippairs'],
  puzzle: [],
  combo: ['quiz', 'matching', 'truefalse', 'shortanswer', 'anagram', 'crossword', 'wordsearch', 'missingletters', 'flippairs'],
}

export function isCandidateTarget(sourceType: ActivityKind, targetType: ActivityKind): boolean {
  return CANDIDATE_TARGETS[sourceType].includes(targetType)
}

export function convertActivity(
  source: ParsedActivity,
  targetType: ActivityKind,
  seedKey: string,
): ConvertedActivity | null {
  if (source.type === targetType) return null
  if (!isCandidateTarget(source.type, targetType)) return null

  const sourceCount = countSourceItems(source)
  if (sourceCount === 0) return null

  const seed = hashSeed(`${seedKey}:${targetType}`)
  const random = createMulberry32(seed)

  if (targetType === 'groupsort') {
    if (source.type !== 'quiz') return null
    const extracted = extractGroupSortFromQuiz(source.questions)
    if (!extracted) return null
    return buildGroupSortFromGroups(source.settings, extracted.groups, sourceCount, extracted.keptCount)
  }

  if (targetType === 'truefalse') {
    if (source.type !== 'combo') return null
    const extracted = extractTrueFalseFromCombo(source.blocks)
    if (!extracted) return null
    return buildTrueFalseFromItems(source.settings, extracted.items, sourceCount)
  }

  if (targetType === 'quiz' && source.type === 'groupsort') {
    const extracted = extractQuizFromGroupSort(source.groups, random)
    if (!extracted) return null
    return buildQuizFromQuestions(source.settings, extracted.questions, sourceCount, extracted.keptCount)
  }

  if (targetType === 'shortanswer' && source.type === 'groupsort') {
    const extracted = extractShortAnswerFromGroupSort(source.groups)
    if (!extracted) return null
    return buildShortAnswerFromQuestions(source.settings, extracted.questions, sourceCount)
  }

  if (targetType === 'quiz' && source.type === 'combo') {
    const extracted = extractQuizFromCombo(source.blocks, random)
    if (!extracted) return null
    return buildQuizFromQuestions(source.settings, extracted.questions, sourceCount, extracted.keptCount)
  }

  const entries = extractTermEntries(source)
  if (entries.length === 0) return null

  switch (targetType) {
    case 'quiz':
      return buildQuizFromEntries(source.settings, entries, sourceCount, random, source.type === 'shortanswer')
    case 'matching':
      return buildMatchingFromEntries(source.settings, entries, sourceCount)
    case 'fillblanks': {
      const extracted = extractFillBlanksFromEntries(entries, sourceCount)
      if (!extracted) return null
      return buildFillBlanksFromContent(source.settings, extracted.content, sourceCount, extracted.keptCount)
    }
    case 'shortanswer':
      return buildShortAnswerFromEntries(source.settings, entries, extractQuestionAnswers(source), sourceCount)
    case 'anagram':
      return buildAnagramFromEntries(source.settings, entries, sourceCount)
    case 'flippairs':
      return buildFlipPairsFromEntries(source.settings, entries, sourceCount)
    case 'crossword':
      return buildCrosswordFromEntries(source.settings, entries, sourceCount, seed)
    case 'wordsearch':
      return buildWordSearchFromEntries(source.settings, entries, sourceCount, seed)
    case 'missingletters':
      return buildMissingLettersFromEntries(source.settings, entries, sourceCount, random)
    case 'rankorder':
    case 'puzzle':
    case 'combo':
      return null
  }
}

export function getCompatibleTemplates(source: ParsedActivity, seedKey: string): CompatibleTemplatesResult {
  const candidates = CANDIDATE_TARGETS[source.type]
  const compatibleTemplates: ActivityKind[] = []
  const details: CompatibleTemplateInfo[] = []

  for (const targetType of candidates) {
    const converted = convertActivity(source, targetType, seedKey)
    if (!converted) continue
    compatibleTemplates.push(targetType)
    details.push({
      type: targetType,
      keptCount: converted.keptCount,
      totalCount: converted.totalCount,
    })
  }

  return { compatibleTemplates, details }
}
