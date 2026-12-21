import type { ActivityKind } from '@nataskium/shared/schemas'
import type { ConvertedActivity, ParsedActivity } from '@nataskium/shared/template-switch'
import { parseStoredActivityRow, type RawActivityRow } from '../../../shared/application'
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
import { isShareTokenFormat } from './loadPlayableQuiz'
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

function seedKeyOf(row: RawActivityRow): string {
  return `${row.id}:${row.updatedAt.toISOString()}`
}

function parsedToPlayable(parsed: ParsedActivity, meta: { id: string; updatedAt: Date }): PlayableActivityEntry {
  const { settings } = parsed
  switch (parsed.type) {
    case 'quiz':
      return {
        type: 'quiz',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          shuffleQuestions: settings.shuffleQuestions,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          questions: parsed.questions,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'matching':
      return {
        type: 'matching',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          pairs: parsed.pairs,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'truefalse':
      return {
        type: 'truefalse',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          shuffleQuestions: settings.shuffleQuestions,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          items: parsed.items,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'fillblanks':
      return {
        type: 'fillblanks',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          segments: parsed.content.segments,
          blanks: parsed.content.blanks,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'groupsort':
      return {
        type: 'groupsort',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          groups: parsed.groups,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'anagram':
      return {
        type: 'anagram',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          shuffleQuestions: settings.shuffleQuestions,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          items: parsed.items,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'flippairs':
      return {
        type: 'flippairs',
        activity: {
          title: settings.title,
          timer: settings.timer,
          introTheme: settings.introTheme,
          cards: parsed.cards,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'puzzle':
      return {
        type: 'puzzle',
        activity: {
          title: settings.title,
          timer: settings.timer,
          introTheme: settings.introTheme,
          content: parsed.content,
          updatedAt: meta.updatedAt,
        },
      }
    case 'crossword':
      return {
        type: 'crossword',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          content: parsed.content,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'wordsearch':
      return {
        type: 'wordsearch',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          content: parsed.content,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'rankorder':
      return {
        type: 'rankorder',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          prompt: parsed.content.prompt,
          startLabel: parsed.content.startLabel,
          endLabel: parsed.content.endLabel,
          items: parsed.content.items,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'shortanswer':
      return {
        type: 'shortanswer',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          shuffleQuestions: settings.shuffleQuestions,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          questions: parsed.questions,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'missingletters':
      return {
        type: 'missingletters',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          shuffleQuestions: settings.shuffleQuestions,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          content: parsed.content,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    case 'combo':
      return {
        type: 'combo',
        activity: {
          id: meta.id,
          title: settings.title,
          showAnswers: settings.showAnswers,
          shuffleQuestions: settings.shuffleQuestions,
          gradingScale: settings.gradingScale,
          customGradingScale: settings.customGradingScale,
          timer: settings.timer,
          introTheme: settings.introTheme,
          blocks: parsed.blocks,
          updatedAt: meta.updatedAt,
          isSwitched: false,
        },
      }
    default:
      return assertNever(parsed)
  }
}

function convertedToPlayable(converted: ConvertedActivity, meta: { id: string; updatedAt: Date }): PlayableActivityEntry {
  switch (converted.type) {
    case 'quiz':
      return {
        type: 'quiz',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          shuffleQuestions: converted.input.shuffleQuestions,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          questions: converted.input.questions,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'matching':
      return {
        type: 'matching',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          pairs: converted.input.pairs,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'truefalse':
      return {
        type: 'truefalse',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          shuffleQuestions: converted.input.shuffleQuestions,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          items: converted.input.items,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'fillblanks':
      return {
        type: 'fillblanks',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          segments: converted.input.segments,
          blanks: converted.input.blanks,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'groupsort':
      return {
        type: 'groupsort',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          groups: converted.input.groups,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'anagram':
      return {
        type: 'anagram',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          shuffleQuestions: converted.input.shuffleQuestions,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          items: converted.input.items,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'flippairs':
      return {
        type: 'flippairs',
        activity: {
          title: converted.input.title,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          cards: converted.input.cards,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'crossword':
      return {
        type: 'crossword',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          content: converted.input.content,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'wordsearch':
      return {
        type: 'wordsearch',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          content: converted.input.content,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'shortanswer':
      return {
        type: 'shortanswer',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          shuffleQuestions: converted.input.shuffleQuestions,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          questions: converted.input.questions,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    case 'missingletters':
      return {
        type: 'missingletters',
        activity: {
          id: meta.id,
          title: converted.input.title,
          showAnswers: converted.input.showAnswers,
          shuffleQuestions: converted.input.shuffleQuestions,
          gradingScale: converted.input.gradingScale,
          customGradingScale: converted.input.customGradingScale,
          timer: converted.input.timer,
          introTheme: converted.input.introTheme,
          content: converted.input.content,
          updatedAt: meta.updatedAt,
          isSwitched: true,
        },
      }
    default:
      return assertNever(converted)
  }
}

export type PlayActivityResolver = {
  resolveForGet(shareToken: string, context?: PlaySwitchContext): Promise<ResolvedPlayActivity | null>
  sources: PlayActivitySources
}

export function makePlayActivityResolver(deps: {
  repository: PlayActivityRepository
  allowSwitch: boolean
  cache?: SwitchCache
}): PlayActivityResolver {
  const cache = deps.cache ?? createSwitchCache()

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

    const seedKey = seedKeyOf(row)
    const meta = { id: row.id, updatedAt: row.updatedAt }

    let entry: PlayableActivityEntry
    if (effectiveType === parsed.type) {
      entry = parsedToPlayable(parsed, meta)
    } else {
      const converted = cache.convert(seedKey, parsed, effectiveType)
      if (converted === null) return null
      entry = convertedToPlayable(converted, meta)
    }

    const compatibleTemplates =
      canSwitch && expectedType === undefined ? cache.getCompatible(seedKey, parsed).compatibleTemplates : undefined
    return { entry, originalType: parsed.type, compatibleTemplates }
  }

  const sources: PlayActivitySources = {
    quizzes: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'quiz')
        return resolved?.entry.type === 'quiz' ? resolved.entry.activity : null
      },
    },
    matchings: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'matching')
        return resolved?.entry.type === 'matching' ? resolved.entry.activity : null
      },
    },
    trueFalses: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'truefalse')
        return resolved?.entry.type === 'truefalse' ? resolved.entry.activity : null
      },
    },
    fillBlanks: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'fillblanks')
        return resolved?.entry.type === 'fillblanks' ? resolved.entry.activity : null
      },
    },
    groupSort: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'groupsort')
        return resolved?.entry.type === 'groupsort' ? resolved.entry.activity : null
      },
    },
    anagram: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'anagram')
        return resolved?.entry.type === 'anagram' ? resolved.entry.activity : null
      },
    },
    flipPairs: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'flippairs')
        return resolved?.entry.type === 'flippairs' ? resolved.entry.activity : null
      },
    },
    puzzle: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'puzzle')
        return resolved?.entry.type === 'puzzle' ? resolved.entry.activity : null
      },
    },
    crossword: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'crossword')
        return resolved?.entry.type === 'crossword' ? resolved.entry.activity : null
      },
    },
    wordSearch: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'wordsearch')
        return resolved?.entry.type === 'wordsearch' ? resolved.entry.activity : null
      },
    },
    rankOrder: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'rankorder')
        return resolved?.entry.type === 'rankorder' ? resolved.entry.activity : null
      },
    },
    shortAnswer: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'shortanswer')
        return resolved?.entry.type === 'shortanswer' ? resolved.entry.activity : null
      },
    },
    missingLetters: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'missingletters')
        return resolved?.entry.type === 'missingletters' ? resolved.entry.activity : null
      },
    },
    combo: {
      findByShareToken: async (token, ctx) => {
        const resolved = await resolveCore(token, ctx, 'combo')
        return resolved?.entry.type === 'combo' ? resolved.entry.activity : null
      },
    },
  }

  return {
    resolveForGet: (shareToken, context) => resolveCore(shareToken, context),
    sources,
  }
}
