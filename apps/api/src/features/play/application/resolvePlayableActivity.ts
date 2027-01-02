import type { ActivityKind } from '@nataskium/shared/schemas'
import {
  createMulberry32,
  hashSeed,
  seededShuffle,
  type ConvertedActivity,
  type ParsedActivity,
} from '@nataskium/shared/template-switch'
import { parseStoredActivityRow, switchCacheKey, templateSeedKey } from '../../../shared/application'
import { assertNever } from '../../../shared/utils'
import type {
  PlayActivityRepository,
  PlayAnagramSource,
  PlayComboSource,
  PlayCrosswordSource,
  PlayFillBlanksSource,
  PlayFlipPairsSource,
  PlayGroupSortSource,
  PlayMatchingSource,
  PlayMissingLettersSource,
  PlayPuzzleSource,
  PlayQuizSource,
  PlayRankOrderSource,
  PlayShortAnswerSource,
  PlaySwitchContext,
  PlayTrueFalseSource,
  PlayWordSearchSource,
  PlayableAnagram,
  PlayableCombo,
  PlayableCrossword,
  PlayableFillBlanks,
  PlayableFlipPairs,
  PlayableGroupSort,
  PlayableMatching,
  PlayableMissingLetters,
  PlayablePuzzle,
  PlayableQuiz,
  PlayableRankOrder,
  PlayableShortAnswer,
  PlayableTrueFalse,
  PlayableWordSearch,
} from '../types'
import { revealsHiddenAnswers } from './hiddenAnswers'
import { isShareTokenFormat } from './loadPlayableQuiz'
import type { GameVersion } from './quizVersion'
import { createSwitchCache, type SwitchCache } from './switchCache'

export type PlayableActivityEntry =
  | { type: 'quiz'; activity: PlayableQuiz }
  | { type: 'matching'; activity: PlayableMatching }
  | { type: 'truefalse'; activity: PlayableTrueFalse }
  | { type: 'fillblanks'; activity: PlayableFillBlanks }
  | { type: 'groupsort'; activity: PlayableGroupSort }
  | { type: 'anagram'; activity: PlayableAnagram }
  | { type: 'flippairs'; activity: PlayableFlipPairs }
  | { type: 'puzzle'; activity: PlayablePuzzle }
  | { type: 'crossword'; activity: PlayableCrossword }
  | { type: 'wordsearch'; activity: PlayableWordSearch }
  | { type: 'rankorder'; activity: PlayableRankOrder }
  | { type: 'shortanswer'; activity: PlayableShortAnswer }
  | { type: 'missingletters'; activity: PlayableMissingLetters }
  | { type: 'combo'; activity: PlayableCombo }

export type ResolvedPlayActivity = {
  entry: PlayableActivityEntry
  originalType: ActivityKind
  compatibleTemplates?: ActivityKind[]
}

export type PlayActivitySources = {
  quizzes: PlayQuizSource
  matchings: PlayMatchingSource
  trueFalses: PlayTrueFalseSource
  fillBlanks: PlayFillBlanksSource
  groupSort: PlayGroupSortSource
  anagram: PlayAnagramSource
  flipPairs: PlayFlipPairsSource
  puzzle: PlayPuzzleSource
  crossword: PlayCrosswordSource
  wordSearch: PlayWordSearchSource
  rankOrder: PlayRankOrderSource
  shortAnswer: PlayShortAnswerSource
  missingLetters: PlayMissingLettersSource
  combo: PlayComboSource
}

type PlayableMeta = { id: string; updatedAt: Date; version?: string }
type PlayableSettings = Pick<PlayableQuiz, 'title' | 'showAnswers' | 'timer' | 'introTheme' | 'shuffleQuestions' | 'gradingScale' | 'customGradingScale'>

// Общие поля заданий: timed — у всех типов, graded — у оцениваемых, shuffled — ещё и со случайным порядком вопросов
function playableFields(settings: PlayableSettings, meta: PlayableMeta) {
  const timed = {
    title: settings.title,
    timer: settings.timer,
    introTheme: settings.introTheme,
    updatedAt: meta.updatedAt,
    version: meta.version,
  }
  const graded = {
    ...timed,
    id: meta.id,
    showAnswers: settings.showAnswers,
    gradingScale: settings.gradingScale,
    customGradingScale: settings.customGradingScale,
  }
  return { timed, graded, shuffled: { ...graded, shuffleQuestions: settings.shuffleQuestions } }
}

function parsedToPlayable(parsed: ParsedActivity, meta: PlayableMeta): PlayableActivityEntry {
  const { timed, graded, shuffled } = playableFields(parsed.settings, meta)
  const isSwitched = false
  switch (parsed.type) {
    case 'quiz':
      return { type: 'quiz', activity: { ...shuffled, questions: parsed.questions, isSwitched } }
    case 'matching':
      return { type: 'matching', activity: { ...graded, pairs: parsed.pairs, isSwitched } }
    case 'truefalse':
      return { type: 'truefalse', activity: { ...shuffled, items: parsed.items, isSwitched } }
    case 'fillblanks': {
      const { segments, blanks } = parsed.content
      return { type: 'fillblanks', activity: { ...graded, segments, blanks, isSwitched } }
    }
    case 'groupsort':
      return { type: 'groupsort', activity: { ...graded, groups: parsed.groups, isSwitched } }
    case 'anagram':
      return { type: 'anagram', activity: { ...shuffled, items: parsed.items, isSwitched } }
    case 'flippairs':
      return { type: 'flippairs', activity: { ...timed, cards: parsed.cards, isSwitched } }
    case 'puzzle':
      return { type: 'puzzle', activity: { ...timed, content: parsed.content } }
    case 'crossword':
      return { type: 'crossword', activity: { ...graded, content: parsed.content, isSwitched } }
    case 'wordsearch':
      return { type: 'wordsearch', activity: { ...graded, content: parsed.content, isSwitched } }
    case 'rankorder': {
      const { prompt, startLabel, endLabel, items } = parsed.content
      return { type: 'rankorder', activity: { ...graded, prompt, startLabel, endLabel, items, isSwitched } }
    }
    case 'shortanswer':
      return { type: 'shortanswer', activity: { ...shuffled, questions: parsed.questions, isSwitched } }
    case 'missingletters':
      return { type: 'missingletters', activity: { ...shuffled, content: parsed.content, isSwitched } }
    case 'combo':
      return { type: 'combo', activity: { ...shuffled, blocks: parsed.blocks, isSwitched } }
    default:
      return assertNever(parsed)
  }
}

function shufflePlayOrder<T>(items: readonly T[], seedKey: string, target: ActivityKind): T[] {
  return seededShuffle(items, createMulberry32(hashSeed(`${seedKey}:${target}:play-order`)))
}

function convertedToPlayable(
  converted: ConvertedActivity,
  meta: PlayableMeta,
  sourceType: ActivityKind,
  seedKey: string,
): PlayableActivityEntry {
  const { timed, graded, shuffled } = playableFields(converted.input, meta)
  const isSwitched = true
  switch (converted.type) {
    case 'quiz': {
      // Из «Сортировки» вопросы идут блоками по группам: перемешиваем на сервере, чтобы не раскрывать разбиение
      const questions =
        sourceType === 'groupsort'
          ? shufflePlayOrder(converted.input.questions, seedKey, 'quiz')
          : converted.input.questions
      return { type: 'quiz', activity: { ...shuffled, questions, isSwitched } }
    }
    case 'matching':
      return { type: 'matching', activity: { ...graded, pairs: converted.input.pairs, isSwitched } }
    case 'truefalse':
      return { type: 'truefalse', activity: { ...shuffled, items: converted.input.items, isSwitched } }
    case 'fillblanks': {
      const { segments, blanks } = converted.input
      return { type: 'fillblanks', activity: { ...graded, segments, blanks, isSwitched } }
    }
    case 'groupsort':
      return { type: 'groupsort', activity: { ...graded, groups: converted.input.groups, isSwitched } }
    case 'anagram': {
      // Из этих заданий слова идут в исходной последовательности: перемешиваем порядок
      const items =
        sourceType === 'rankorder' || sourceType === 'groupsort' || sourceType === 'combo'
          ? shufflePlayOrder(converted.input.items, seedKey, 'anagram')
          : converted.input.items
      return { type: 'anagram', activity: { ...shuffled, items, isSwitched } }
    }
    case 'flippairs':
      return { type: 'flippairs', activity: { ...timed, cards: converted.input.cards, isSwitched } }
    case 'crossword':
      return { type: 'crossword', activity: { ...graded, content: converted.input.content, isSwitched } }
    case 'wordsearch': {
      // Номер найденного слова уходит в ответе проверки: порядок не должен зависеть от исходного задания.
      // Случайное совпадение с ним допустимо: запрет совпадения сам выдавал бы порядок двух слов
      const words = shufflePlayOrder(converted.input.content.words, seedKey, 'wordsearch')
      return { type: 'wordsearch', activity: { ...graded, content: { ...converted.input.content, words }, isSwitched } }
    }
    case 'shortanswer': {
      const questions =
        sourceType === 'groupsort'
          ? shufflePlayOrder(converted.input.questions, seedKey, 'shortanswer')
          : converted.input.questions
      return { type: 'shortanswer', activity: { ...shuffled, questions, isSwitched } }
    }
    case 'missingletters':
      return { type: 'missingletters', activity: { ...shuffled, content: converted.input.content, isSwitched } }
    default:
      return assertNever(converted)
  }
}

type PlayableByType = { [E in PlayableActivityEntry as E['type']]: E['activity'] }

export type PlayActivityResolver = {
  resolveForGet(shareToken: string, context?: PlaySwitchContext): Promise<ResolvedPlayActivity | null>
  sources: PlayActivitySources
}

export function makePlayActivityResolver(deps: {
  repository: PlayActivityRepository
  allowSwitch: boolean
  cache?: SwitchCache
  gameVersion?: GameVersion
}): PlayActivityResolver {
  const cache: SwitchCache = deps.cache ?? createSwitchCache()

  async function resolveCore(
    shareToken: string,
    context?: PlaySwitchContext,
    expectedType?: ActivityKind,
  ): Promise<ResolvedPlayActivity | null> {
    if (!isShareTokenFormat(shareToken)) return null
    const row = await deps.repository.findAnyByShareToken(shareToken)
    if (row === null) return null

    const canSwitch =
      deps.allowSwitch || (context?.requesterTeacherId !== undefined && context.requesterTeacherId === row.teacherId)
    const requestedTemplate = context?.template

    // Учащийся или чужой учитель не может запрашивать ?template=
    if (requestedTemplate !== undefined && !canSwitch) return null

    if (expectedType !== undefined && (requestedTemplate ?? row.type) !== expectedType) return null
    const parsed = parseStoredActivityRow(row)
    const effectiveType = requestedTemplate ?? parsed.type

    // Учителю форматы не ограничиваем: копию библиотечного задания с ответами он может взять и так
    const isGuest = context?.requesterTeacherId === undefined
    if (isGuest && revealsHiddenAnswers(parsed, effectiveType)) return null

    const seedKey = templateSeedKey(row)
    const cacheKey = switchCacheKey(row)
    const meta = { id: row.id, updatedAt: row.updatedAt, version: deps.gameVersion?.(row.id, parsed) }

    let entry: PlayableActivityEntry
    if (effectiveType === parsed.type) {
      entry = parsedToPlayable(parsed, meta)
    } else {
      const converted = cache.convert(cacheKey, parsed, effectiveType, seedKey)
      if (converted === null) return null
      entry = convertedToPlayable(converted, meta, parsed.type, seedKey)
    }

    const compatibleTemplates =
      canSwitch && expectedType === undefined
        ? cache
            .getCompatible(cacheKey, parsed, seedKey)
            .compatibleTemplates.filter((template) => !isGuest || !revealsHiddenAnswers(parsed, template))
        : undefined
    return { entry, originalType: parsed.type, compatibleTemplates }
  }

  function sourceOf<K extends ActivityKind>(type: K) {
    return {
      async findByShareToken(token: string, context?: PlaySwitchContext): Promise<PlayableByType[K] | null> {
        const resolved = await resolveCore(token, context, type)
        // TypeScript не сужает обобщённый K: соответствие type и activity задаёт PlayableActivityEntry
        return resolved?.entry.type === type ? (resolved.entry.activity as PlayableByType[K]) : null
      },
    }
  }

  const sources: PlayActivitySources = {
    quizzes: sourceOf('quiz'),
    matchings: sourceOf('matching'),
    trueFalses: sourceOf('truefalse'),
    fillBlanks: sourceOf('fillblanks'),
    groupSort: sourceOf('groupsort'),
    anagram: sourceOf('anagram'),
    flipPairs: sourceOf('flippairs'),
    puzzle: sourceOf('puzzle'),
    crossword: sourceOf('crossword'),
    wordSearch: sourceOf('wordsearch'),
    rankOrder: sourceOf('rankorder'),
    shortAnswer: sourceOf('shortanswer'),
    missingLetters: sourceOf('missingletters'),
    combo: sourceOf('combo'),
  }

  return {
    resolveForGet: (shareToken, context) => resolveCore(shareToken, context),
    sources,
  }
}
