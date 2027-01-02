import {
  GROUP_SORT_GROUP_NAME_MAX_LENGTH,
  GROUP_SORT_ITEM_TEXT_MAX_LENGTH,
  MAX_BLANK_WORD_LENGTH,
  MAX_FILL_BLANKS,
  MAX_FILL_BLANKS_TEXT_LENGTH,
  MAX_GROUP_SORT_GROUPS,
  MAX_GROUP_SORT_ITEMS_PER_GROUP,
  MAX_GROUP_SORT_TOTAL_ITEMS,
  MIN_FILL_BLANKS,
  MIN_GROUP_SORT_GROUPS,
  MIN_GROUP_SORT_TOTAL_ITEMS,
  OPTION_TEXT_MAX_LENGTH,
  QUESTION_TEXT_MAX_LENGTH,
  fillBlankKey,
  groupSortKey,
  matchingKey,
  shortAnswerVariantSchema,
  type ComboBlock,
  type FillBlanksContent,
  type GroupSortGroup,
  type QuizQuestion,
  type ShortAnswerQuestion,
  type TrueFalseItem,
} from '../schemas'
import { isShortAnswerMatch, shortAnswerKey } from '../short-answer'
import { seededShuffle } from './seed'
import type { ParsedActivity, TermEntry } from './types'

const BLANK_MARKER_GLOBAL_RE = /_{2,}|…/g
const FILL_BLANK_CONTEXT_SIDE_MAX = 85
const MIN_QUIZ_DISTRACTORS = 1
const MAX_QUIZ_DISTRACTORS = 3

export const MIN_RETENTION_RATIO = 0.5

export function meetsRetention(keptCount: number, sourceCount: number, maxTarget: number, minTarget: number): boolean {
  if (keptCount < minTarget) return false
  const effectiveSource = Math.min(sourceCount, maxTarget)
  return keptCount >= Math.ceil(effectiveSource * MIN_RETENTION_RATIO)
}

export function normalizeInlineText(text: string): string {
  return text.normalize('NFC').replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' ').trim()
}

export function clipText(text: string, maxLength: number): string {
  const normalized = normalizeInlineText(text).replace(/\s+/g, ' ')
  if (normalized.length <= maxLength) return normalized
  const chars = [...normalized]
  if (chars.length <= maxLength) return normalized
  return `${chars.slice(0, maxLength - 1).join('').trimEnd()}…`
}

function buildFillBlankClue(before: string, after: string): string {
  const leftRaw = before.replace(/\s+/g, ' ').trimStart()
  const rightRaw = after.replace(/\s+/g, ' ').trimEnd()

  let left = leftRaw
  if (left.length > FILL_BLANK_CONTEXT_SIDE_MAX) {
    const slice = left.slice(-FILL_BLANK_CONTEXT_SIDE_MAX)
    const spaceIdx = slice.indexOf(' ')
    left = `…${(spaceIdx >= 0 ? slice.slice(spaceIdx + 1) : slice).trimStart()}`
  }

  let right = rightRaw
  if (right.length > FILL_BLANK_CONTEXT_SIDE_MAX) {
    const slice = right.slice(0, FILL_BLANK_CONTEXT_SIDE_MAX)
    const spaceIdx = slice.lastIndexOf(' ')
    right = `${(spaceIdx >= 0 ? slice.slice(0, spaceIdx) : slice).trimEnd()}…`
  }

  const joined = `${left}___${right}`.replace(/\s+/g, ' ').trim()
  return clipText(joined, QUESTION_TEXT_MAX_LENGTH)
}

export function countSourceItems(source: ParsedActivity): number {
  switch (source.type) {
    case 'quiz':
      return source.questions.length
    case 'matching':
      return source.pairs.length
    case 'truefalse':
      return source.items.length
    case 'fillblanks':
      return source.content.blanks.length
    case 'groupsort':
      return source.groups.reduce((sum, group) => sum + group.items.length, 0)
    case 'anagram':
      return source.items.length
    case 'puzzle':
      return source.content.size ** 2
    case 'flippairs':
      return source.cards.length
    case 'crossword':
      return source.content.words.length
    case 'wordsearch':
      return source.content.words.length
    case 'rankorder':
      return source.content.items.length
    case 'shortanswer':
      return source.questions.length
    case 'missingletters':
      return source.content.format === 'words' ? source.content.items.length : 0
    case 'combo':
      return source.blocks.reduce(
        (sum, block) => sum + (block.kind === 'rankorder' ? block.content.items.length : 1),
        0,
      )
  }
}

export function extractTermEntries(source: ParsedActivity): TermEntry[] {
  switch (source.type) {
    case 'quiz': {
      const entries: TermEntry[] = []
      for (const question of source.questions) {
        const correctOptions = question.options.filter((option) => option.isCorrect)
        if (correctOptions.length !== 1) continue
        const term = normalizeInlineText(correctOptions[0]!.text)
        if (term === '') continue
        entries.push({
          term,
          clue: normalizeInlineText(question.text),
          altTerms: [],
          imageId: question.imageId,
        })
      }
      return entries
    }
    case 'matching':
      return source.pairs.map((pair) => ({
        term: normalizeInlineText(pair.term),
        clue: normalizeInlineText(pair.definition),
        altTerms: [],
        imageId: null,
      }))
    case 'fillblanks':
      return source.content.blanks.map((blank, index) => ({
        term: normalizeInlineText(blank),
        clue: buildFillBlankClue(source.content.segments[index] ?? '', source.content.segments[index + 1] ?? ''),
        altTerms: [],
        imageId: null,
      }))
    case 'groupsort':
      return source.groups.flatMap((group) =>
        group.items.map((item) => ({
          term: normalizeInlineText(item),
          clue: normalizeInlineText(group.name),
          altTerms: [],
          imageId: null,
        })),
      )
    case 'anagram':
      return source.items.map((item) => ({
        term: normalizeInlineText(item.word),
        clue: normalizeInlineText(item.hint),
        altTerms: [],
        imageId: null,
      }))
    case 'puzzle':
      return []
    case 'flippairs':
      return source.cards.map((card) => ({
        term: normalizeInlineText(card.text),
        clue: '',
        altTerms: [],
        imageId: card.imageId,
      }))
    case 'crossword':
      return source.content.words.map((word) => ({
        term: normalizeInlineText(word.word),
        clue: normalizeInlineText(word.clue),
        altTerms: [],
        imageId: null,
      }))
    case 'wordsearch':
      return source.content.words.map((word) => ({
        term: normalizeInlineText(word.word),
        clue: '',
        altTerms: [],
        imageId: null,
      }))
    case 'rankorder':
      return source.content.items.map((item) => ({
        term: normalizeInlineText(item.text),
        clue: '',
        altTerms: [],
        imageId: item.imageId,
      }))
    case 'shortanswer':
      return source.questions.map((question) => ({
        term: normalizeInlineText(question.answers[0] ?? ''),
        clue: normalizeInlineText(question.text),
        altTerms: question.answers.slice(1).map(normalizeInlineText),
        imageId: question.imageId,
      }))
    case 'missingletters':
      if (source.content.format !== 'words') return []
      return source.content.items.map((item) => ({
        term: normalizeInlineText(item.word),
        clue: normalizeInlineText(item.hint),
        altTerms: [],
        imageId: item.imageId,
      }))
    case 'combo': {
      const entries: TermEntry[] = []
      for (const block of source.blocks) {
        if (block.kind === 'quiz') {
          const correctOptions = block.question.options.filter((option) => option.isCorrect)
          if (correctOptions.length !== 1) continue
          const term = normalizeInlineText(correctOptions[0]!.text)
          if (term === '') continue
          entries.push({
            term,
            clue: normalizeInlineText(block.question.text),
            altTerms: [],
            imageId: block.question.imageId,
          })
        } else if (block.kind === 'shortanswer') {
          entries.push({
            term: normalizeInlineText(block.question.answers[0] ?? ''),
            clue: normalizeInlineText(block.question.text),
            altTerms: block.question.answers.slice(1).map(normalizeInlineText),
            imageId: block.question.imageId,
          })
        } else if (block.kind === 'anagram') {
          entries.push({
            term: normalizeInlineText(block.item.word),
            clue: normalizeInlineText(block.item.hint),
            altTerms: [],
            imageId: null,
          })
        } else if (block.kind === 'missingletters') {
          entries.push({
            term: normalizeInlineText(block.item.word),
            clue: normalizeInlineText(block.item.hint),
            altTerms: [],
            imageId: block.item.imageId,
          })
        } else if (block.kind === 'rankorder') {
          for (const item of block.content.items) {
            entries.push({
              term: normalizeInlineText(item.text),
              clue: '',
              altTerms: [],
              imageId: item.imageId,
            })
          }
        }
      }
      return entries
    }
    case 'truefalse':
      return []
  }
}

export type QuestionAnswers = { clue: string; imageId: string | null; answers: readonly string[] }

export function toQuestionAnswers(entry: TermEntry): QuestionAnswers {
  return { clue: entry.clue, imageId: entry.imageId, answers: [entry.term, ...entry.altTerms] }
}

// Тот же текст с другой картинкой — другой вопрос. Без картинки их не различить: подходят ответы всех
export function collectAcceptedAnswers(
  questions: readonly QuestionAnswers[],
  clue: string,
  imageId: string | null,
): string[] {
  const clueKey = matchingKey(clue)
  return questions
    .filter((question) => matchingKey(question.clue) === clueKey && (imageId === null || question.imageId === imageId))
    .flatMap((question) => question.answers)
}

function quizQuestionAnswers({ text, imageId, options }: QuizQuestion): QuestionAnswers {
  return {
    clue: text,
    imageId,
    answers: options.filter((option) => option.isCorrect).map((option) => normalizeInlineText(option.text)),
  }
}

// Вопросы с несколькими верными вариантами сами не переносятся, но их ответы верны и для вопроса с тем же текстом
export function extractQuestionAnswers(source: ParsedActivity): QuestionAnswers[] {
  if (source.type === 'quiz') return source.questions.map(quizQuestionAnswers)
  if (source.type === 'combo') return source.blocks.flatMap(comboQuestionAnswers)
  return extractTermEntries(source).map(toQuestionAnswers)
}

function comboQuestionAnswers(block: ComboBlock): QuestionAnswers[] {
  switch (block.kind) {
    case 'quiz':
      return [quizQuestionAnswers(block.question)]
    case 'shortanswer':
      return [{ clue: block.question.text, imageId: block.question.imageId, answers: block.question.answers.map(normalizeInlineText) }]
    case 'anagram':
      return [{ clue: block.item.hint, imageId: null, answers: [normalizeInlineText(block.item.word)] }]
    case 'missingletters':
      return [{ clue: block.item.hint, imageId: block.item.imageId, answers: [normalizeInlineText(block.item.word)] }]
    default:
      return []
  }
}

// В банке каждый ответ можно использовать только один раз.
export function hasAlternativeInBank(entries: readonly TermEntry[]): boolean {
  const keys = new Set(entries.map(({ term }) => shortAnswerKey(term)))
  return entries.some(({ altTerms }) => altTerms.some((answer) => keys.has(shortAnswerKey(answer))))
}

export function extractFillBlanksFromEntries(
  entries: readonly TermEntry[],
  sourceCount: number,
): { content: FillBlanksContent; keptCount: number } | null {
  const kept: TermEntry[] = []
  const seenBlanks = new Set<string>()
  const parts: Array<{ before: string; after: string; blank: string }> = []

  for (const entry of entries) {
    if (parts.length >= MAX_FILL_BLANKS) break
    if (entry.term === '' || entry.term.length > MAX_BLANK_WORD_LENGTH) continue
    const blankKey = fillBlankKey(entry.term)
    if (seenBlanks.has(blankKey)) continue

    const matches = [...entry.clue.matchAll(BLANK_MARKER_GLOBAL_RE)]
    if (matches.length !== 1) continue
    const match = matches[0]!
    const start = match.index ?? -1
    if (start < 0) continue

    const before = entry.clue.slice(0, start)
    const after = entry.clue.slice(start + match[0].length)
    seenBlanks.add(blankKey)
    kept.push(entry)
    parts.push({ before, after, blank: entry.term })
  }

  if (!meetsRetention(parts.length, sourceCount, MAX_FILL_BLANKS, MIN_FILL_BLANKS)) return null
  if (hasAlternativeInBank(kept)) return null

  const segments: string[] = [parts[0]!.before]
  const blanks: string[] = [parts[0]!.blank]
  for (let i = 1; i < parts.length; i += 1) {
    segments.push(`${parts[i - 1]!.after}\n${parts[i]!.before}`)
    blanks.push(parts[i]!.blank)
  }
  segments.push(parts[parts.length - 1]!.after)

  const totalLength = segments.reduce((sum, segment) => sum + segment.length, 0)
  if (totalLength > MAX_FILL_BLANKS_TEXT_LENGTH) return null

  return { content: { segments, blanks }, keptCount: blanks.length }
}

export function extractGroupSortFromQuiz(
  questions: readonly QuizQuestion[],
): { groups: GroupSortGroup[]; keptCount: number } | null {
  const byGroup = new Map<string, { name: string; items: string[] }>()
  const seenItems = new Set<string>()
  let totalItems = 0

  for (const question of questions) {
    const correctOptions = question.options.filter((option) => option.isCorrect)
    if (correctOptions.length !== 1) return null
    const groupName = normalizeInlineText(correctOptions[0]!.text)
    const itemText = normalizeInlineText(question.text).replace(/\s+/g, ' ')
    if (groupName === '' || groupName.length > GROUP_SORT_GROUP_NAME_MAX_LENGTH) return null
    if (itemText === '' || itemText.length > GROUP_SORT_ITEM_TEXT_MAX_LENGTH) return null

    const itemKey = groupSortKey(itemText)
    if (seenItems.has(itemKey)) continue
    seenItems.add(itemKey)

    const gKey = groupSortKey(groupName)
    let bucket = byGroup.get(gKey)
    if (!bucket) {
      bucket = { name: groupName, items: [] }
      byGroup.set(gKey, bucket)
    }
    if (bucket.items.length >= MAX_GROUP_SORT_ITEMS_PER_GROUP) continue
    bucket.items.push(itemText)
    totalItems += 1
    if (totalItems >= MAX_GROUP_SORT_TOTAL_ITEMS) break
  }

  const groups = [...byGroup.values()]
  if (groups.length < MIN_GROUP_SORT_GROUPS || groups.length > MAX_GROUP_SORT_GROUPS) return null
  if (!meetsRetention(totalItems, questions.length, MAX_GROUP_SORT_TOTAL_ITEMS, MIN_GROUP_SORT_TOTAL_ITEMS)) {
    return null
  }
  return { groups, keptCount: totalItems }
}

export function extractQuizFromGroupSort(
  groups: readonly GroupSortGroup[],
  random: () => number,
): { questions: QuizQuestion[]; keptCount: number } | null {
  if (groups.length < MIN_GROUP_SORT_GROUPS) return null
  const groupNames = groups.map((group) => normalizeInlineText(group.name))
  if (groupNames.some((name) => name === '' || name.length > OPTION_TEXT_MAX_LENGTH)) return null

  const questions: QuizQuestion[] = []
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    const group = groups[groupIndex]!
    for (const item of group.items) {
      const options = seededShuffle(
        groupNames.map((name, idx) => ({
          text: name,
          isCorrect: idx === groupIndex,
          imageId: null,
        })),
        random,
      )
      questions.push({
        text: normalizeInlineText(item),
        imageId: null,
        options,
      })
    }
  }
  return { questions, keptCount: questions.length }
}

export function extractShortAnswerFromGroupSort(
  groups: readonly GroupSortGroup[],
): { questions: ShortAnswerQuestion[]; keptCount: number } | null {
  const validGroups = groups.filter((group) => shortAnswerVariantSchema.safeParse(group.name).success)
  if (validGroups.length !== groups.length) return null

  const questions: ShortAnswerQuestion[] = []
  for (const group of validGroups) {
    const answer = normalizeInlineText(group.name)
    for (const item of group.items) {
      questions.push({
        text: normalizeInlineText(item),
        imageId: null,
        answers: [answer],
      })
    }
  }
  return { questions, keptCount: questions.length }
}

export function extractQuizFromCombo(
  blocks: readonly ComboBlock[],
  random: () => number,
): { questions: QuizQuestion[]; keptCount: number } | null {
  const termPool = new Map<string, string>()
  for (const block of blocks) {
    if (block.kind === 'quiz') {
      for (const option of block.question.options) {
        const text = normalizeInlineText(option.text)
        if (text !== '' && text.length <= OPTION_TEXT_MAX_LENGTH) {
          termPool.set(matchingKey(text), text)
        }
      }
    } else if (block.kind === 'shortanswer') {
      const text = normalizeInlineText(block.question.answers[0] ?? '')
      if (text !== '' && text.length <= OPTION_TEXT_MAX_LENGTH) {
        termPool.set(matchingKey(text), text)
      }
    } else if (block.kind === 'anagram') {
      const text = normalizeInlineText(block.item.word)
      if (text !== '' && text.length <= OPTION_TEXT_MAX_LENGTH) {
        termPool.set(matchingKey(text), text)
      }
    } else if (block.kind === 'missingletters') {
      const text = normalizeInlineText(block.item.word)
      if (text !== '' && text.length <= OPTION_TEXT_MAX_LENGTH) {
        termPool.set(matchingKey(text), text)
      }
    }
  }

  const answeredQuestions = blocks.flatMap(comboQuestionAnswers)
  const questions: QuizQuestion[] = []
  const seenImages = new Set<string>()
  const takeImage = (imageId: string | null): string | null => {
    if (imageId === null || seenImages.has(imageId)) return null
    seenImages.add(imageId)
    return imageId
  }

  const buildSingleAnswerQuestion = (
    clue: string,
    term: string,
    imageId: string | null,
    isShortAnswer = false,
  ): QuizQuestion | null => {
    if (clue === '' || clue.length > QUESTION_TEXT_MAX_LENGTH) return null
    if (term === '' || term.length > OPTION_TEXT_MAX_LENGTH) return null
    const shownImageId = imageId !== null && !seenImages.has(imageId) ? imageId : null
    const accepted = collectAcceptedAnswers(answeredQuestions, clue, shownImageId)
    const acceptedKeys = new Set([term, ...accepted].map(matchingKey))
    const distractorCandidates = [...termPool.entries()]
      .filter(([key]) => !acceptedKeys.has(key))
      .map(([, value]) => value)
      .filter((text) => !isShortAnswer || !isShortAnswerMatch(text, accepted))
    if (distractorCandidates.length < MIN_QUIZ_DISTRACTORS) return null
    const distractors = seededShuffle(distractorCandidates, random).slice(0, MAX_QUIZ_DISTRACTORS)
    const options = seededShuffle(
      [
        { text: term, isCorrect: true, imageId: null },
        ...distractors.map((text) => ({ text, isCorrect: false, imageId: null })),
      ],
      random,
    )
    return { text: clue, imageId: takeImage(imageId), options }
  }

  for (const block of blocks) {
    if (block.kind === 'quiz') {
      questions.push({
        text: block.question.text,
        imageId: takeImage(block.question.imageId),
        options: block.question.options.map((option) => ({
          text: option.text,
          isCorrect: option.isCorrect,
          imageId: takeImage(option.imageId),
        })),
      })
    } else if (block.kind === 'shortanswer') {
      const built = buildSingleAnswerQuestion(
        normalizeInlineText(block.question.text),
        normalizeInlineText(block.question.answers[0] ?? ''),
        block.question.imageId,
        true,
      )
      if (built) questions.push(built)
    } else if (block.kind === 'anagram') {
      const built = buildSingleAnswerQuestion(
        normalizeInlineText(block.item.hint),
        normalizeInlineText(block.item.word),
        null,
      )
      if (built) questions.push(built)
    } else if (block.kind === 'missingletters') {
      const built = buildSingleAnswerQuestion(
        normalizeInlineText(block.item.hint),
        normalizeInlineText(block.item.word),
        block.item.imageId,
      )
      if (built) questions.push(built)
    }
  }

  if (!meetsRetention(questions.length, blocks.length, blocks.length, 1)) return null
  return { questions, keptCount: questions.length }
}

export function extractTrueFalseFromCombo(
  blocks: readonly ComboBlock[],
): { items: TrueFalseItem[]; keptCount: number } | null {
  const seen = new Set<string>()
  const items: TrueFalseItem[] = []
  for (const block of blocks) {
    if (block.kind !== 'truefalse') continue
    const key = matchingKey(block.item.statement)
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ statement: block.item.statement, answer: block.item.answer })
  }
  if (!meetsRetention(items.length, blocks.length, blocks.length, 2)) return null
  return { items, keptCount: items.length }
}
