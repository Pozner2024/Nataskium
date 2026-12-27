import { createHash } from 'node:crypto'
import { extractGapAnswers, toCodePoints } from '@nataskium/shared/missing-letters'
import {
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  MATCHING_ACTIVITY,
  MISSING_LETTERS_ACTIVITY,
  QUIZ_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  anagramItemsSchema,
  comboBlocksSchema,
  crosswordContentSchema,
  fillBlanksContentSchema,
  groupSortGroupsSchema,
  isStatsSupportedActivity,
  matchingPairSchema,
  missingLettersContentSchema,
  shortAnswerQuestionSchema,
  trueFalseItemSchema,
  wordSearchContentSchema,
  type ActivityKind,
} from '@nataskium/shared/schemas'
import { z } from 'zod'
import { assertNever } from '../../../shared/utils'
import type { StatItemDescriptor } from '../types'

const MAX_CONTEXT_SIDE = 24

const storedQuizQuestionsSchema = z.array(
  z.object({
    text: z.string(),
    imageId: z.string().nullable().default(null),
    options: z.array(
      z.object({
        text: z.string(),
        imageId: z.string().nullable().default(null),
        isCorrect: z.boolean(),
      }),
    ),
  }),
)

const storedMatchingPairsSchema = z.array(matchingPairSchema)
const storedTrueFalseItemsSchema = z.array(trueFalseItemSchema)
const storedShortAnswerQuestionsSchema = z.array(shortAnswerQuestionSchema)

// Рекурсивно сортируем ключи объектов, чтобы JSONB из PostgreSQL и JS-объекты в памяти давали одинаковый SHA-256
function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryVal]) => entryVal !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${entries.map(([key, entryVal]) => `${JSON.stringify(key)}:${canonicalStringify(entryVal)}`).join(',')}}`
}

function trimEdge(text: string, fromStart: boolean): string {
  const chars = toCodePoints(text.replace(/\s+/g, ' '))
  if (chars.length <= MAX_CONTEXT_SIDE) return chars.join('')
  return fromStart ? `${chars.slice(0, MAX_CONTEXT_SIDE).join('')}…` : `…${chars.slice(-MAX_CONTEXT_SIDE).join('')}`
}

function buildContextSnippet(before: string, after: string): string {
  const left = trimEdge(before, false)
  const right = trimEdge(after, true)
  return `${left}[___]${right}`.trim()
}

function highlightGapInWord(word: string, start: number, end: number): string {
  const chars = toCodePoints(word)
  return `${chars.slice(0, start).join('')}[${chars.slice(start, end).join('')}]${chars.slice(end).join('')}`
}

export function extractStatItemDescriptors(type: ActivityKind, rawContent: unknown): StatItemDescriptor[] {
  if (!isStatsSupportedActivity(type)) return []

  switch (type) {
    case QUIZ_ACTIVITY: {
      const parsed = storedQuizQuestionsSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.map((question) => ({
        label: question.text,
        sublabel: null,
      }))
    }
    case TRUE_FALSE_ACTIVITY: {
      const parsed = storedTrueFalseItemsSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.map((item) => ({
        label: item.statement,
        sublabel: null,
      }))
    }
    case MATCHING_ACTIVITY: {
      const parsed = storedMatchingPairsSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.map((pair) => ({
        label: pair.term,
        sublabel: pair.definition,
      }))
    }
    case FILL_BLANKS_ACTIVITY: {
      const parsed = fillBlanksContentSchema.safeParse(rawContent)
      if (!parsed.success) return []
      const { segments, blanks } = parsed.data
      return blanks.map((blank, index) => ({
        label: blank,
        sublabel: buildContextSnippet(segments[index] ?? '', segments[index + 1] ?? ''),
      }))
    }
    case GROUP_SORT_ACTIVITY: {
      const parsed = groupSortGroupsSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.flatMap((group) =>
        group.items.map((item) => ({
          label: item,
          sublabel: group.name,
        })),
      )
    }
    case ANAGRAM_ACTIVITY: {
      const parsed = anagramItemsSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.map((item) => ({
        label: item.word,
        sublabel: item.hint || null,
      }))
    }
    case CROSSWORD_ACTIVITY: {
      const parsed = crosswordContentSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.words.map((word) => ({
        label: word.word,
        sublabel: word.clue,
      }))
    }
    case WORD_SEARCH_ACTIVITY: {
      const parsed = wordSearchContentSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.words.map((entry) => ({
        label: entry.word,
        sublabel: null,
      }))
    }
    case SHORT_ANSWER_ACTIVITY: {
      const parsed = storedShortAnswerQuestionsSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.map((question) => ({
        label: question.text,
        sublabel: question.answers.join(' / '),
      }))
    }
    case MISSING_LETTERS_ACTIVITY: {
      const parsed = missingLettersContentSchema.safeParse(rawContent)
      if (!parsed.success) return []
      const content = parsed.data
      if (content.format === 'words') {
        return content.items.flatMap((item) =>
          item.gaps.map((gap) => ({
            label: highlightGapInWord(item.word, gap.start, gap.end),
            sublabel: item.hint || null,
          })),
        )
      }
      const chars = toCodePoints(content.text)
      const answers = extractGapAnswers(content.text, content.gaps)
      return content.gaps.map((gap, index) => ({
        label: answers[index] ?? '',
        sublabel: buildContextSnippet(chars.slice(0, gap.start).join(''), chars.slice(gap.end).join('')),
      }))
    }
    case COMBO_ACTIVITY: {
      const parsed = comboBlocksSchema.safeParse(rawContent)
      if (!parsed.success) return []
      return parsed.data.map((block) => {
        switch (block.kind) {
          case 'quiz':
            return { label: block.question.text, sublabel: null, blockKind: 'quiz' as const }
          case 'truefalse':
            return { label: block.item.statement, sublabel: null, blockKind: 'truefalse' as const }
          case 'shortanswer':
            return {
              label: block.question.text,
              sublabel: block.question.answers.join(' / '),
              blockKind: 'shortanswer' as const,
            }
          case 'anagram':
            return {
              label: block.item.word,
              sublabel: block.item.hint || null,
              blockKind: 'anagram' as const,
            }
          case 'missingletters':
            return {
              label: block.item.word,
              sublabel: block.item.hint || null,
              blockKind: 'missingletters' as const,
            }
          case 'rankorder':
            return {
              label: block.content.prompt || block.content.items.map((item) => item.text).join(' → '),
              sublabel: block.content.prompt ? block.content.items.map((item) => item.text).join(' → ') : null,
              blockKind: 'rankorder' as const,
            }
        }
      })
    }
    default:
      return assertNever(type)
  }
}

// Канонизированное валидированное содержимое задания целиком (варианты, картинки, дистракторы, answerMode):
// любое редактирование вопросов меняет content_hash и сбрасывает устаревшую статистику (ADR-0022)
function parseCanonicalContent(type: ActivityKind, rawContent: unknown): unknown {
  if (!isStatsSupportedActivity(type)) return rawContent
  switch (type) {
    case QUIZ_ACTIVITY: {
      const parsed = storedQuizQuestionsSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case TRUE_FALSE_ACTIVITY: {
      const parsed = storedTrueFalseItemsSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case MATCHING_ACTIVITY: {
      const parsed = storedMatchingPairsSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case FILL_BLANKS_ACTIVITY: {
      const parsed = fillBlanksContentSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case GROUP_SORT_ACTIVITY: {
      const parsed = groupSortGroupsSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case ANAGRAM_ACTIVITY: {
      const parsed = anagramItemsSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case CROSSWORD_ACTIVITY: {
      const parsed = crosswordContentSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case WORD_SEARCH_ACTIVITY: {
      const parsed = wordSearchContentSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case SHORT_ANSWER_ACTIVITY: {
      const parsed = storedShortAnswerQuestionsSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case MISSING_LETTERS_ACTIVITY: {
      const parsed = missingLettersContentSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    case COMBO_ACTIVITY: {
      const parsed = comboBlocksSchema.safeParse(rawContent)
      return parsed.success ? parsed.data : rawContent
    }
    default:
      return assertNever(type)
  }
}

export function computeStatsContentHash(type: ActivityKind, rawContent: unknown): string {
  const payload = { type, content: parseCanonicalContent(type, rawContent) }
  return createHash('sha256').update(canonicalStringify(payload)).digest('hex')
}
