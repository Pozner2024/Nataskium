import {
  DEFAULT_INTRO_THEME_KEY,
  activityKindSchema,
  anagramInputSchema,
  comboInputSchema,
  crosswordInputSchema,
  fillBlanksContentSchema,
  fillBlanksInputSchema,
  flipPairsInputSchema,
  groupSortInputSchema,
  introThemeKeySchema,
  matchingInputSchema,
  missingLettersInputSchema,
  puzzleInputSchema,
  quizInputSchema,
  rankOrderContentSchema,
  rankOrderInputSchema,
  shortAnswerInputSchema,
  timerFromColumns,
  trueFalseInputSchema,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import type { ActivityBaseSettings, ParsedActivity } from '@nataskium/shared/template-switch'
import { assertNever } from '../utils'

export type RawActivityRow = {
  id: string
  teacherId: string
  type: string
  title: string
  showAnswers: boolean
  shuffleQuestions: boolean
  gradingScale: string | null
  customGradingScale: unknown
  groupSlug: string
  timerMode: string
  timeLimitSeconds: number | null
  introTheme: string
  questions: unknown
  folderId?: string | null
  updatedAt: Date
}

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function makeBaseSettings(
  data: {
    title: string
    showAnswers: boolean
    gradingScale: ActivityBaseSettings['gradingScale']
    customGradingScale?: ActivityBaseSettings['customGradingScale']
    group: string
    timer: ActivityBaseSettings['timer']
    introTheme: ActivityBaseSettings['introTheme']
    shuffleQuestions?: boolean
  },
): ActivityBaseSettings {
  return {
    title: data.title,
    showAnswers: data.showAnswers,
    shuffleQuestions: Boolean(data.shuffleQuestions),
    gradingScale: data.gradingScale,
    customGradingScale: data.customGradingScale ?? null,
    group: data.group,
    timer: data.timer,
    introTheme: data.introTheme,
  }
}

export function parseStoredActivityRow(row: RawActivityRow): ParsedActivity {
  const parsedType = activityKindSchema.safeParse(row.type)
  if (!parsedType.success) throw new Error(`Stored activity ${row.id} has unknown type "${row.type}"`)

  const common = {
    title: row.title,
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
  }

  const kind = parsedType.data
  switch (kind) {
    case 'quiz': {
      const parsed = quizInputSchema.safeParse({ ...common, shuffleQuestions: row.shuffleQuestions, questions: row.questions })
      if (!parsed.success) throw new Error(`Stored quiz ${row.id} does not match the quiz schema`)
      return { type: 'quiz', settings: makeBaseSettings(parsed.data), questions: parsed.data.questions }
    }
    case 'matching': {
      const parsed = matchingInputSchema.safeParse({ ...common, pairs: row.questions })
      if (!parsed.success) throw new Error(`Stored matching ${row.id} does not match the matching schema`)
      return { type: 'matching', settings: makeBaseSettings(parsed.data), pairs: parsed.data.pairs }
    }
    case 'truefalse': {
      const parsed = trueFalseInputSchema.safeParse({ ...common, shuffleQuestions: row.shuffleQuestions, items: row.questions })
      if (!parsed.success) throw new Error(`Stored true/false ${row.id} does not match the true/false schema`)
      return { type: 'truefalse', settings: makeBaseSettings(parsed.data), items: parsed.data.items }
    }
    case 'fillblanks': {
      const content = fillBlanksContentSchema.safeParse(row.questions)
      if (!content.success) throw new Error(`Stored fill-blanks ${row.id} does not match the fill-blanks schema`)
      const parsed = fillBlanksInputSchema.safeParse({ ...common, segments: content.data.segments, blanks: content.data.blanks })
      if (!parsed.success) throw new Error(`Stored fill-blanks ${row.id} does not match the fill-blanks schema`)
      return {
        type: 'fillblanks',
        settings: makeBaseSettings(parsed.data),
        content: { segments: parsed.data.segments, blanks: parsed.data.blanks },
      }
    }
    case 'groupsort': {
      const parsed = groupSortInputSchema.safeParse({ ...common, groups: row.questions })
      if (!parsed.success) throw new Error(`Stored group-sort ${row.id} does not match the group-sort schema`)
      return { type: 'groupsort', settings: makeBaseSettings(parsed.data), groups: parsed.data.groups }
    }
    case 'anagram': {
      const parsed = anagramInputSchema.safeParse({ ...common, shuffleQuestions: row.shuffleQuestions, items: row.questions })
      if (!parsed.success) throw new Error(`Stored anagram ${row.id} does not match the anagram schema`)
      return { type: 'anagram', settings: makeBaseSettings(parsed.data), items: parsed.data.items }
    }
    case 'flippairs': {
      const parsed = flipPairsInputSchema.safeParse({
        title: common.title,
        group: common.group,
        timer: common.timer,
        introTheme: common.introTheme,
        showAnswers: false,
        gradingScale: null,
        cards: row.questions,
      })
      if (!parsed.success) throw new Error(`Stored flip-pairs ${row.id} does not match the flip-pairs schema`)
      return { type: 'flippairs', settings: makeBaseSettings(parsed.data), cards: parsed.data.cards }
    }
    case 'puzzle': {
      const parsed = puzzleInputSchema.safeParse({
        title: common.title,
        group: common.group,
        timer: common.timer,
        introTheme: common.introTheme,
        showAnswers: row.showAnswers,
        gradingScale: row.gradingScale,
        content: row.questions,
      })
      if (!parsed.success) throw new Error(`Stored puzzle ${row.id} does not match the puzzle schema`)
      return { type: 'puzzle', settings: makeBaseSettings(parsed.data), content: parsed.data.content }
    }
    case 'crossword': {
      const parsed = crosswordInputSchema.safeParse({ ...common, content: row.questions })
      if (!parsed.success) throw new Error(`Stored crossword ${row.id} does not match the crossword schema`)
      return { type: 'crossword', settings: makeBaseSettings(parsed.data), content: parsed.data.content }
    }
    case 'wordsearch': {
      const parsed = wordSearchInputSchema.safeParse({ ...common, content: row.questions })
      if (!parsed.success) throw new Error(`Stored word-search ${row.id} does not match the word-search schema`)
      return { type: 'wordsearch', settings: makeBaseSettings(parsed.data), content: parsed.data.content }
    }
    case 'rankorder': {
      const content = rankOrderContentSchema.safeParse(row.questions)
      if (!content.success) throw new Error(`Stored rank-order ${row.id} does not match the rank-order schema`)
      const parsed = rankOrderInputSchema.safeParse({
        title: common.title,
        group: common.group,
        timer: common.timer,
        introTheme: common.introTheme,
        showAnswers: common.showAnswers,
        gradingScale: common.gradingScale,
        customGradingScale: common.customGradingScale,
        prompt: content.data.prompt,
        startLabel: content.data.startLabel,
        endLabel: content.data.endLabel,
        items: content.data.items,
      })
      if (!parsed.success) throw new Error(`Stored rank-order ${row.id} does not match the rank-order schema`)
      return {
        type: 'rankorder',
        settings: makeBaseSettings(parsed.data),
        content: {
          prompt: parsed.data.prompt,
          startLabel: parsed.data.startLabel,
          endLabel: parsed.data.endLabel,
          items: parsed.data.items,
        },
      }
    }
    case 'shortanswer': {
      const parsed = shortAnswerInputSchema.safeParse({ ...common, shuffleQuestions: row.shuffleQuestions, questions: row.questions })
      if (!parsed.success) throw new Error(`Stored short-answer ${row.id} does not match the short-answer schema`)
      return { type: 'shortanswer', settings: makeBaseSettings(parsed.data), questions: parsed.data.questions }
    }
    case 'missingletters': {
      const parsed = missingLettersInputSchema.safeParse({ ...common, shuffleQuestions: row.shuffleQuestions, content: row.questions })
      if (!parsed.success) throw new Error(`Stored missing-letters ${row.id} does not match the missing-letters schema`)
      return { type: 'missingletters', settings: makeBaseSettings(parsed.data), content: parsed.data.content }
    }
    case 'combo': {
      const parsed = comboInputSchema.safeParse({ ...common, shuffleQuestions: row.shuffleQuestions, blocks: row.questions })
      if (!parsed.success) throw new Error(`Stored combo ${row.id} does not match the combo schema`)
      return { type: 'combo', settings: makeBaseSettings(parsed.data), blocks: parsed.data.blocks }
    }
    default:
      return assertNever(kind)
  }
}
