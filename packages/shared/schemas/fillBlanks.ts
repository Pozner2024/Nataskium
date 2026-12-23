import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { introThemeKeySchema } from './introTheme'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { joinCodeSchema, quizBaseSettingsSchema, quizIdSchema, quizTimerSchema, requiredText, shareTokenSchema, versionSchema } from './quiz'
import { quizResultSchema } from './quizResponses'
import { CONTROL_CHARS_EXCEPT_NEWLINE, hasNoUnsafeChars } from './textChars'

// Дублируются в CHECK quizzes_fillblanks_questions_check
export const MIN_FILL_BLANKS = 2
export const MAX_FILL_BLANKS = 20
export const MAX_BLANK_WORD_LENGTH = 60
export const MAX_FILL_BLANKS_TEXT_LENGTH = 3000

const INVALID_CHARS_MESSAGE = 'Text contains invalid characters'

// Сегменты не обрезаются через .trim(): граничные пробелы до и после пропуска — часть связного текста.
// Сохраняем \n (переносы абзацев), нормализуем только \r\n -> \n и \t / \r -> пробел
const normalizeSegmentWhitespace = (text: string) => text.replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' ')

// Нормализация ключа слова для проверки уникальности без учёта регистра, формы Unicode и лишних пробелов
export const fillBlankKey = (text: string): string => text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

const fillBlankSegmentSchema = z
  .string()
  .overwrite(normalizeSegmentWhitespace)
  .max(MAX_FILL_BLANKS_TEXT_LENGTH, `Text must be at most ${MAX_FILL_BLANKS_TEXT_LENGTH} characters`)
  .refine((text) => hasNoUnsafeChars(text, CONTROL_CHARS_EXCEPT_NEWLINE), {
    error: INVALID_CHARS_MESSAGE,
  })

const fillBlankSegmentsSchema = z
  .array(fillBlankSegmentSchema)
  .min(MIN_FILL_BLANKS + 1)
  .max(MAX_FILL_BLANKS + 1)

const fillBlankWordSchema = requiredText(MAX_BLANK_WORD_LENGTH, false)

const fillBlanksWordsSchema = z
  .array(fillBlankWordSchema)
  .min(MIN_FILL_BLANKS, `At least ${MIN_FILL_BLANKS} blanks are required`)
  .max(MAX_FILL_BLANKS, `At most ${MAX_FILL_BLANKS} blanks are allowed`)
  .superRefine((blanks, ctx) => {
    const seen = new Set<string>()
    blanks.forEach((blank, index) => {
      const key = fillBlankKey(blank)
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: [index], message: 'Duplicate text' })
      seen.add(key)
    })
  })

function validateFillBlanksContent(
  data: { segments: string[]; blanks: string[] },
  ctx: z.RefinementCtx,
): void {
  if (data.segments.length !== data.blanks.length + 1) {
    ctx.addIssue({
      code: 'custom',
      path: ['segments'],
      message: 'Segments count must be blanks count plus one',
    })
  }
  if (!data.segments.some((segment) => segment.trim().length > 0)) {
    ctx.addIssue({
      code: 'custom',
      path: ['segments'],
      message: 'Text must contain at least one non-empty segment',
    })
  }
  const totalLength = data.segments.reduce((sum, segment) => sum + segment.length, 0)
  if (totalLength > MAX_FILL_BLANKS_TEXT_LENGTH) {
    ctx.addIssue({
      code: 'custom',
      path: ['segments'],
      message: `Total text length must be at most ${MAX_FILL_BLANKS_TEXT_LENGTH} characters`,
    })
  }
}

const fillBlanksContentShape = {
  segments: fillBlankSegmentsSchema,
  blanks: fillBlanksWordsSchema,
}

export const fillBlanksContentSchema = z
  .strictObject(fillBlanksContentShape)
  .superRefine(validateFillBlanksContent)

const fillBlanksSettingsSchema = quizBaseSettingsSchema

export const fillBlanksInputSchema = fillBlanksSettingsSchema
  .extend(fillBlanksContentShape)
  .strict()
  .superRefine(validateFillBlanksContent)
  .superRefine(refineCustomGradingScale)

// Ответ кабинета на create/get/update
export const fillBlanksResponseSchema = fillBlanksSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  segments: z.array(z.string()).max(MAX_FILL_BLANKS + 1),
  blanks: z.array(z.string()).max(MAX_FILL_BLANKS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Для ученика: только segments и перемешанные сервером words, без blanks (.strict() блокирует случайную утечку)
export const playFillBlanksResponseSchema = z
  .object({
    type: z.literal('fillblanks'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    segments: z.array(z.string()).max(MAX_FILL_BLANKS + 1),
    words: z.array(z.string()).max(MAX_FILL_BLANKS),
  })
  .strict()

export const playFillBlanksFinishInputSchema = z
  .object({
    version: versionSchema,
    answers: z
      .array(z.string().min(1).max(MAX_BLANK_WORD_LENGTH, { abort: true }).nullable())
      .max(MAX_FILL_BLANKS)
      .refine((answers) => {
        const seen = new Set<string>()
        for (const answer of answers) {
          if (answer === null) continue
          const key = fillBlankKey(answer)
          if (seen.has(key)) return false
          seen.add(key)
        }
        return true
      }, 'Words must be unique'),
  })
  .strict()

// review приходит только при showAnswers: массив правильных слов и результатов по каждому пропуску
export const playFillBlanksFinishResponseSchema = z.object({
  result: quizResultSchema,
  review: z
    .object({
      blanks: z.array(z.string()).max(MAX_FILL_BLANKS),
      results: z.array(z.boolean()).max(MAX_FILL_BLANKS),
    })
    .optional(),
})

export type FillBlanksContent = z.infer<typeof fillBlanksContentSchema>
export type FillBlanksInput = z.infer<typeof fillBlanksInputSchema>
export type FillBlanksResponse = z.infer<typeof fillBlanksResponseSchema>
export type PlayFillBlanksResponse = z.infer<typeof playFillBlanksResponseSchema>
export type PlayFillBlanksFinishInput = z.infer<typeof playFillBlanksFinishInputSchema>
export type PlayFillBlanksFinishResponse = z.infer<typeof playFillBlanksFinishResponseSchema>
