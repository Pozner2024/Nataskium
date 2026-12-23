import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import {
  extractGapAnswers,
  isLetterChar,
  normalizeMissingLettersAnswer,
  normalizeMissingLettersLine,
  normalizeMissingLettersMultiline,
  normalizeTextWithGaps,
  toCodePoints,
} from '../missing-letters'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { introThemeKeySchema } from './introTheme'
import {
  PLAY_VERSION_MAX_LENGTH,
  imageIdSchema,
  joinCodeSchema,
  quizBaseSettingsSchema,
  quizIdSchema,
  quizTimerSchema,
  requiredText,
  shareTokenSchema,
} from './quiz'
import { quizResultSchema } from './quizResponses'
import { CONTROL_CHARS_EXCEPT_NEWLINE, hasNoUnsafeChars } from './textChars'
import { rawTextLimit } from './rawTextLimit'

export const MISSING_LETTERS_FORMATS = ['words', 'text'] as const
export const MISSING_LETTERS_ANSWER_MODES = ['keyboard', 'choices'] as const

// Дублируются в CHECK quizzes_missingletters_questions_check
export const MIN_MISSING_LETTERS_WORDS = 2
export const MAX_MISSING_LETTERS_WORDS = 20
export const MISSING_LETTERS_WORD_MIN_LENGTH = 2
export const MISSING_LETTERS_WORD_MAX_LENGTH = 40
export const MISSING_LETTERS_HINT_MAX_LENGTH = 120
export const MIN_MISSING_LETTERS_GAPS_PER_WORD = 1
export const MAX_MISSING_LETTERS_GAPS_PER_WORD = 5
export const MIN_MISSING_LETTERS_TEXT_GAPS = 2
export const MAX_MISSING_LETTERS_TEXT_GAPS = 20
export const MAX_MISSING_LETTERS_TEXT_LENGTH = 2000
export const MAX_MISSING_LETTERS_TOTAL_GAPS = 50
export const MIN_MISSING_LETTERS_GAP_LENGTH = 1
export const MAX_MISSING_LETTERS_GAP_LENGTH = 4
export const MIN_MISSING_LETTERS_DISTRACTORS = 1
export const MAX_MISSING_LETTERS_DISTRACTORS = 3
export const MAX_MISSING_LETTERS_OPTION_LENGTH = 4
export const MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH = 12

const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'

export const missingLettersFormatSchema = z.enum(MISSING_LETTERS_FORMATS)
export const missingLettersAnswerModeSchema = z.enum(MISSING_LETTERS_ANSWER_MODES)

export const missingLettersOptionSchema = z
  .string()
  .max(...rawTextLimit(MAX_MISSING_LETTERS_OPTION_LENGTH, `Option must be ${MIN_MISSING_LETTERS_GAP_LENGTH} to ${MAX_MISSING_LETTERS_OPTION_LENGTH} letters`))
  .overwrite(normalizeMissingLettersLine)
  .refine((text) => {
    const chars = toCodePoints(text)
    return chars.length >= MIN_MISSING_LETTERS_GAP_LENGTH && chars.length <= MAX_MISSING_LETTERS_OPTION_LENGTH
  }, `Option must be ${MIN_MISSING_LETTERS_GAP_LENGTH} to ${MAX_MISSING_LETTERS_OPTION_LENGTH} letters`)
  .refine((text) => toCodePoints(text).every(isLetterChar), 'Option must contain only letters')

export const missingLettersGapSchema = z.strictObject({
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  distractors: z.array(missingLettersOptionSchema).max(MAX_MISSING_LETTERS_DISTRACTORS).default([]),
})

const missingLettersWordTextSchema = z
  .string()
  .max(...rawTextLimit(
    MISSING_LETTERS_WORD_MAX_LENGTH,
    `Word must be ${MISSING_LETTERS_WORD_MIN_LENGTH} to ${MISSING_LETTERS_WORD_MAX_LENGTH} characters`,
  ))
  .refine(
    (text) => {
      const len = toCodePoints(normalizeMissingLettersLine(text)).length
      return len >= MISSING_LETTERS_WORD_MIN_LENGTH && len <= MISSING_LETTERS_WORD_MAX_LENGTH
    },
    `Word must be ${MISSING_LETTERS_WORD_MIN_LENGTH} to ${MISSING_LETTERS_WORD_MAX_LENGTH} characters`,
  )
  .refine((text) => hasNoUnsafeChars(normalizeMissingLettersLine(text)), INVALID_CHARS_MESSAGE)

const missingLettersHintSchema = z
  .string()
  .max(...rawTextLimit(MISSING_LETTERS_HINT_MAX_LENGTH, `Hint must be at most ${MISSING_LETTERS_HINT_MAX_LENGTH} characters`))
  .overwrite(normalizeMissingLettersLine)
  .max(MISSING_LETTERS_HINT_MAX_LENGTH, `Hint must be at most ${MISSING_LETTERS_HINT_MAX_LENGTH} characters`)
  .refine((text) => hasNoUnsafeChars(text), INVALID_CHARS_MESSAGE)
  .default('')

const missingLettersTextBodySchema = z
  .string()
  .max(...rawTextLimit(
    MAX_MISSING_LETTERS_TEXT_LENGTH,
    `Text must be ${MISSING_LETTERS_WORD_MIN_LENGTH} to ${MAX_MISSING_LETTERS_TEXT_LENGTH} characters`,
  ))
  .refine(
    (text) => {
      const len = toCodePoints(normalizeMissingLettersMultiline(text)).length
      return len >= MISSING_LETTERS_WORD_MIN_LENGTH && len <= MAX_MISSING_LETTERS_TEXT_LENGTH
    },
    `Text must be ${MISSING_LETTERS_WORD_MIN_LENGTH} to ${MAX_MISSING_LETTERS_TEXT_LENGTH} characters`,
  )
  .refine(
    (text) => hasNoUnsafeChars(normalizeMissingLettersMultiline(text), CONTROL_CHARS_EXCEPT_NEWLINE),
    INVALID_CHARS_MESSAGE,
  )

export const missingLettersWordItemSchema = z
  .strictObject({
    word: missingLettersWordTextSchema,
    hint: missingLettersHintSchema,
    imageId: imageIdSchema.nullable().default(null),
    gaps: z
      .array(missingLettersGapSchema)
      .min(MIN_MISSING_LETTERS_GAPS_PER_WORD, `At least ${MIN_MISSING_LETTERS_GAPS_PER_WORD} gap is required`)
      .max(MAX_MISSING_LETTERS_GAPS_PER_WORD, `At most ${MAX_MISSING_LETTERS_GAPS_PER_WORD} gaps per word are allowed`),
  })
  .overwrite((item) => {
    const normalized = normalizeTextWithGaps(item.word, item.gaps, 'line')
    return { ...item, word: normalized.text, gaps: normalized.gaps }
  })

type GapValidationItem = z.infer<typeof missingLettersGapSchema>
type AnswerMode = z.infer<typeof missingLettersAnswerModeSchema>

export function validateGapsAgainstText(
  text: string,
  gaps: readonly GapValidationItem[],
  answerMode: AnswerMode,
  basePath: (string | number)[],
  ctx: z.RefinementCtx,
): void {
  const chars = toCodePoints(text)
  const hiddenIndices = new Set<number>()
  let prevEnd = -1

  gaps.forEach((gap, index) => {
    const gapPath = [...basePath, index]
    const spanLen = gap.end - gap.start

    if (gap.start >= gap.end || gap.end > chars.length) {
      ctx.addIssue({ code: 'custom', path: gapPath, message: 'Gap bounds are out of range' })
      return
    }
    if (spanLen < MIN_MISSING_LETTERS_GAP_LENGTH || spanLen > MAX_MISSING_LETTERS_GAP_LENGTH) {
      ctx.addIssue({
        code: 'custom',
        path: gapPath,
        message: `Gap length must be ${MIN_MISSING_LETTERS_GAP_LENGTH} to ${MAX_MISSING_LETTERS_GAP_LENGTH} letters`,
      })
      return
    }
    if (prevEnd >= 0 && gap.start <= prevEnd) {
      ctx.addIssue({ code: 'custom', path: gapPath, message: 'Gaps must be sorted and non-adjacent' })
      return
    }
    prevEnd = gap.end

    const slice = chars.slice(gap.start, gap.end)
    if (!slice.every(isLetterChar)) {
      ctx.addIssue({ code: 'custom', path: gapPath, message: 'Gap must contain only letters' })
      return
    }
    for (let i = gap.start; i < gap.end; i++) {
      hiddenIndices.add(i)
    }

    const expectedKey = normalizeMissingLettersAnswer(slice.join(''))
    if (answerMode === 'choices') {
      if (gap.distractors.length < MIN_MISSING_LETTERS_DISTRACTORS) {
        ctx.addIssue({
          code: 'custom',
          path: [...gapPath, 'distractors'],
          message: `At least ${MIN_MISSING_LETTERS_DISTRACTORS} distractor is required`,
        })
      }
      const seen = new Set<string>([expectedKey])
      gap.distractors.forEach((distractor, dIndex) => {
        const key = normalizeMissingLettersAnswer(distractor)
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: [...gapPath, 'distractors', dIndex],
            message: 'Duplicate or matching distractor',
          })
        }
        seen.add(key)
      })
    } else if (gap.distractors.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: [...gapPath, 'distractors'],
        message: 'Distractors are not allowed in keyboard mode',
      })
    }
  })

  // Проверяем, что в каждом затронутом слове остаётся хотя бы 1 видимая буква
  let cursor = 0
  while (cursor < chars.length) {
    if (!isLetterChar(chars[cursor]!)) {
      cursor++
      continue
    }
    const wordStart = cursor
    while (cursor < chars.length && isLetterChar(chars[cursor]!)) {
      cursor++
    }
    const wordEnd = cursor
    let hiddenInWord = 0
    for (let i = wordStart; i < wordEnd; i++) {
      if (hiddenIndices.has(i)) hiddenInWord++
    }
    if (hiddenInWord > 0 && hiddenInWord === wordEnd - wordStart) {
      ctx.addIssue({
        code: 'custom',
        path: basePath,
        message: 'Word must keep at least one visible letter',
      })
      break
    }
  }
}

export const missingLettersWordsContentSchema = z
  .strictObject({
    format: z.literal('words'),
    answerMode: missingLettersAnswerModeSchema,
    items: z
      .array(missingLettersWordItemSchema)
      .min(MIN_MISSING_LETTERS_WORDS, `At least ${MIN_MISSING_LETTERS_WORDS} words are required`)
      .max(MAX_MISSING_LETTERS_WORDS, `At most ${MAX_MISSING_LETTERS_WORDS} words are allowed`),
  })
  .superRefine((content, ctx) => {
    let totalGaps = 0
    const seenImages = new Set<string>()
    content.items.forEach((item, index) => {
      totalGaps += item.gaps.length
      if (item.imageId !== null) {
        if (seenImages.has(item.imageId)) {
          ctx.addIssue({ code: 'custom', path: ['items', index, 'imageId'], message: 'Duplicate image' })
        }
        seenImages.add(item.imageId)
      }
      validateGapsAgainstText(item.word, item.gaps, content.answerMode, ['items', index, 'gaps'], ctx)
    })
    if (totalGaps > MAX_MISSING_LETTERS_TOTAL_GAPS) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: `At most ${MAX_MISSING_LETTERS_TOTAL_GAPS} gaps in total are allowed`,
      })
    }
  })

export const missingLettersTextContentSchema = z
  .strictObject({
    format: z.literal('text'),
    answerMode: missingLettersAnswerModeSchema,
    text: missingLettersTextBodySchema,
    gaps: z
      .array(missingLettersGapSchema)
      .min(MIN_MISSING_LETTERS_TEXT_GAPS, `At least ${MIN_MISSING_LETTERS_TEXT_GAPS} gaps are required`)
      .max(MAX_MISSING_LETTERS_TEXT_GAPS, `At most ${MAX_MISSING_LETTERS_TEXT_GAPS} gaps are allowed`),
  })
  .overwrite((content) => {
    const normalized = normalizeTextWithGaps(content.text, content.gaps, 'multiline')
    return { ...content, text: normalized.text, gaps: normalized.gaps }
  })
  .superRefine((content, ctx) => {
    validateGapsAgainstText(content.text, content.gaps, content.answerMode, ['gaps'], ctx)
  })

export const missingLettersContentSchema = z.discriminatedUnion('format', [
  missingLettersWordsContentSchema,
  missingLettersTextContentSchema,
])

export function countMissingLettersGaps(content: MissingLettersContent): number {
  if (content.format === 'text') return content.gaps.length
  return content.items.reduce((sum, item) => sum + item.gaps.length, 0)
}

export function extractAllMissingLettersAnswers(content: MissingLettersContent): string[] {
  if (content.format === 'text') return extractGapAnswers(content.text, content.gaps)
  return content.items.flatMap((item) => extractGapAnswers(item.word, item.gaps))
}

const missingLettersSettingsSchema = quizBaseSettingsSchema

export const missingLettersInputSchema = missingLettersSettingsSchema
  .extend({
    shuffleQuestions: z.boolean().default(false),
    content: missingLettersContentSchema,
  })
  .strict()
  .superRefine(refineCustomGradingScale)

const imageUrlSchema = z.url({ protocol: /^https?$/ }).nullable()

export const missingLettersResponseWordItemSchema = z.strictObject({
  word: z.string(),
  hint: z.string(),
  imageId: imageIdSchema.nullable(),
  imageUrl: imageUrlSchema,
  gaps: z.array(missingLettersGapSchema),
})

export const missingLettersResponseContentSchema = z.discriminatedUnion('format', [
  z.strictObject({
    format: z.literal('words'),
    answerMode: missingLettersAnswerModeSchema,
    items: z.array(missingLettersResponseWordItemSchema).max(MAX_MISSING_LETTERS_WORDS),
  }),
  z.strictObject({
    format: z.literal('text'),
    answerMode: missingLettersAnswerModeSchema,
    text: z.string(),
    gaps: z.array(missingLettersGapSchema).max(MAX_MISSING_LETTERS_TEXT_GAPS),
  }),
])

export const missingLettersResponseSchema = missingLettersSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  shuffleQuestions: z.boolean().optional(),
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  content: missingLettersResponseContentSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Публичная модель страницы задания: только видимые сегменты и перемешанные варианты (без скрытых букв, gapLength и imageId)
const playChoiceOptionSchema = z.string().refine((text) => {
  const len = toCodePoints(text).length
  return len >= MIN_MISSING_LETTERS_GAP_LENGTH && len <= MAX_MISSING_LETTERS_OPTION_LENGTH
})
const playChoicesListSchema = z.array(
  z.array(playChoiceOptionSchema).min(2).max(MAX_MISSING_LETTERS_DISTRACTORS + 1),
)

export const playMissingLettersWordItemSchema = z.strictObject({
  segments: z
    .array(z.string())
    .min(MIN_MISSING_LETTERS_GAPS_PER_WORD + 1)
    .max(MAX_MISSING_LETTERS_GAPS_PER_WORD + 1),
  hint: z.string(),
  imageUrl: imageUrlSchema,
  choices: playChoicesListSchema.max(MAX_MISSING_LETTERS_GAPS_PER_WORD).optional(),
})

export const playMissingLettersContentSchema = z.discriminatedUnion('format', [
  z.strictObject({
    format: z.literal('words'),
    items: z.array(playMissingLettersWordItemSchema).min(MIN_MISSING_LETTERS_WORDS).max(MAX_MISSING_LETTERS_WORDS),
  }),
  z.strictObject({
    format: z.literal('text'),
    segments: z.array(z.string()).min(MIN_MISSING_LETTERS_TEXT_GAPS + 1).max(MAX_MISSING_LETTERS_TEXT_GAPS + 1),
    choices: playChoicesListSchema.max(MAX_MISSING_LETTERS_TEXT_GAPS).optional(),
  }),
])

export const playMissingLettersResponseSchema = z
  .object({
    type: z.literal('missingletters'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    shuffleQuestions: z.boolean().optional(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    answerMode: missingLettersAnswerModeSchema,
    content: playMissingLettersContentSchema,
  })
  .strict()

export const playMissingLettersCheckInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  itemIndex: z.number().int().min(0).max(MAX_MISSING_LETTERS_WORDS - 1),
  answers: z
    .array(z.string().trim().min(1).max(MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH))
    .min(MIN_MISSING_LETTERS_GAPS_PER_WORD)
    .max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
})

export const playMissingLettersCheckResponseSchema = z.strictObject({
  results: z.array(z.boolean()).min(MIN_MISSING_LETTERS_GAPS_PER_WORD).max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
  correctAnswers: z.array(z.string()).min(MIN_MISSING_LETTERS_GAPS_PER_WORD).max(MAX_MISSING_LETTERS_GAPS_PER_WORD),
})

export const playMissingLettersFinishInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  answers: z
    .array(z.string().max(MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH).nullable())
    .max(MAX_MISSING_LETTERS_TOTAL_GAPS),
})

export const playMissingLettersFinishResponseSchema = z.strictObject({
  result: quizResultSchema,
  review: z
    .strictObject({
      results: z.array(z.boolean()).max(MAX_MISSING_LETTERS_TOTAL_GAPS),
      correctAnswers: z.array(z.string()).max(MAX_MISSING_LETTERS_TOTAL_GAPS),
    })
    .optional(),
})

export const missingLettersTitleSchema = requiredText(120)

export type MissingLettersFormat = z.infer<typeof missingLettersFormatSchema>
export type MissingLettersAnswerMode = z.infer<typeof missingLettersAnswerModeSchema>
export type MissingLettersGap = z.infer<typeof missingLettersGapSchema>
export type MissingLettersWordItem = z.infer<typeof missingLettersWordItemSchema>
export type MissingLettersWordsContent = z.infer<typeof missingLettersWordsContentSchema>
export type MissingLettersTextContent = z.infer<typeof missingLettersTextContentSchema>
export type MissingLettersContent = z.infer<typeof missingLettersContentSchema>
export type MissingLettersInput = z.infer<typeof missingLettersInputSchema>
export type MissingLettersResponseWordItem = z.infer<typeof missingLettersResponseWordItemSchema>
export type MissingLettersResponseContent = z.infer<typeof missingLettersResponseContentSchema>
export type MissingLettersResponse = z.infer<typeof missingLettersResponseSchema>
export type PlayMissingLettersWordItem = z.infer<typeof playMissingLettersWordItemSchema>
export type PlayMissingLettersContent = z.infer<typeof playMissingLettersContentSchema>
export type PlayMissingLettersResponse = z.infer<typeof playMissingLettersResponseSchema>
export type PlayMissingLettersCheckInput = z.infer<typeof playMissingLettersCheckInputSchema>
export type PlayMissingLettersCheckResponse = z.infer<typeof playMissingLettersCheckResponseSchema>
export type PlayMissingLettersFinishInput = z.infer<typeof playMissingLettersFinishInputSchema>
export type PlayMissingLettersFinishResponse = z.infer<typeof playMissingLettersFinishResponseSchema>
