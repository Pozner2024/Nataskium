import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { shortAnswerKey, tokenizeShortAnswer } from '../short-answer'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { introThemeKeySchema } from './introTheme'
import {
  PLAY_VERSION_MAX_LENGTH,
  imageIdSchema,
  quizIdSchema,
  quizBaseSettingsSchema,
  quizTimerSchema,
  requiredText,
  joinCodeSchema,
  shareTokenSchema,
} from './quiz'
import { quizResultSchema } from './quizResponses'

// Дублируются в CHECK quizzes_shortanswer_questions_check
export const MIN_SHORT_ANSWER_QUESTIONS = 1
export const MAX_SHORT_ANSWER_QUESTIONS = 50
export const SHORT_ANSWER_QUESTION_MAX_LENGTH = 200
export const SHORT_ANSWER_TEXT_MAX_LENGTH = 60
export const SHORT_ANSWER_MAX_WORDS = 2
export const MIN_SHORT_ANSWER_VARIANTS = 1
export const MAX_SHORT_ANSWER_VARIANTS = 2
export const SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH = 120

export const shortAnswerVariantSchema = requiredText(SHORT_ANSWER_TEXT_MAX_LENGTH)
  .refine((text) => text.split(/\s+/).length <= SHORT_ANSWER_MAX_WORDS, {
    error: `Answer must be at most ${SHORT_ANSWER_MAX_WORDS} words`,
  })
  .refine(
    (text) => {
      const tokens = tokenizeShortAnswer(text)
      return tokens.length >= 1 && tokens.length <= SHORT_ANSWER_MAX_WORDS
    },
    { error: `Answer must be 1 to ${SHORT_ANSWER_MAX_WORDS} words` },
  )

export const shortAnswerQuestionSchema = z
  .strictObject({
    text: requiredText(SHORT_ANSWER_QUESTION_MAX_LENGTH, true),
    imageId: imageIdSchema.nullable().default(null),
    answers: z
      .array(shortAnswerVariantSchema)
      .min(MIN_SHORT_ANSWER_VARIANTS, `At least ${MIN_SHORT_ANSWER_VARIANTS} answer is required`)
      .max(MAX_SHORT_ANSWER_VARIANTS, `At most ${MAX_SHORT_ANSWER_VARIANTS} answers are allowed`),
  })
  .superRefine((question, ctx) => {
    const seen = new Set<string>()
    question.answers.forEach((answer, index) => {
      const key = shortAnswerKey(answer)
      if (key !== '' && seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['answers', index], message: 'Duplicate answer' })
      }
      seen.add(key)
    })
  })

export const shortAnswerQuestionsSchema = z
  .array(shortAnswerQuestionSchema)
  .min(MIN_SHORT_ANSWER_QUESTIONS, `At least ${MIN_SHORT_ANSWER_QUESTIONS} question is required`)
  .max(MAX_SHORT_ANSWER_QUESTIONS, `At most ${MAX_SHORT_ANSWER_QUESTIONS} questions are allowed`)
  .superRefine((questions, ctx) => {
    const seenImages = new Set<string>()
    questions.forEach((question, index) => {
      if (question.imageId === null) return
      if (seenImages.has(question.imageId)) {
        ctx.addIssue({ code: 'custom', path: [index, 'imageId'], message: 'Duplicate image' })
      }
      seenImages.add(question.imageId)
    })
  })

const shortAnswerSettingsSchema = quizBaseSettingsSchema

export const shortAnswerInputSchema = shortAnswerSettingsSchema
  .extend({
    shuffleQuestions: z.boolean().default(false),
    questions: shortAnswerQuestionsSchema,
  })
  .strict()
  .superRefine(refineCustomGradingScale)

const imageUrlSchema = z.url({ protocol: /^https?$/ }).nullable()

export const shortAnswerResponseQuestionSchema = z.object({
  text: z.string(),
  imageId: imageIdSchema.nullable(),
  imageUrl: imageUrlSchema,
  answers: z.array(z.string()).min(MIN_SHORT_ANSWER_VARIANTS).max(MAX_SHORT_ANSWER_VARIANTS),
})

export const shortAnswerResponseSchema = shortAnswerSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  shuffleQuestions: z.boolean().optional(),
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  questions: z.array(shortAnswerResponseQuestionSchema).max(MAX_SHORT_ANSWER_QUESTIONS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Для страницы задания: только вопросы и адреса картинок, без answers и без imageId
export const playShortAnswerQuestionSchema = z.strictObject({
  text: z.string(),
  imageUrl: imageUrlSchema,
})

export const playShortAnswerResponseSchema = z
  .object({
    type: z.literal('shortanswer'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    shuffleQuestions: z.boolean().optional(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    questions: z.array(playShortAnswerQuestionSchema).min(MIN_SHORT_ANSWER_QUESTIONS).max(MAX_SHORT_ANSWER_QUESTIONS),
  })
  .strict()

export const playShortAnswerCheckInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  questionIndex: z.number().int().min(0).max(MAX_SHORT_ANSWER_QUESTIONS - 1),
  answer: z.string().trim().min(1).max(SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH),
})

export const playShortAnswerCheckResponseSchema = z.strictObject({
  correct: z.boolean(),
  correctAnswer: z.string(),
})

// answers[i] — строка ответа на вопрос i, null — не отвечено. Длину проверяет use-case
export const playShortAnswerFinishInputSchema = z.strictObject({
  version: z.string().min(1).max(PLAY_VERSION_MAX_LENGTH),
  answers: z.array(z.string().max(SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH).nullable()).max(MAX_SHORT_ANSWER_QUESTIONS),
})

// review приходит только при showAnswers: correctAnswer — основной ответ учителя
export const playShortAnswerFinishResponseSchema = z.strictObject({
  result: quizResultSchema,
  review: z
    .array(z.strictObject({ correct: z.boolean(), correctAnswer: z.string() }))
    .max(MAX_SHORT_ANSWER_QUESTIONS)
    .optional(),
})

export type ShortAnswerQuestion = z.infer<typeof shortAnswerQuestionSchema>
export type ShortAnswerResponseQuestion = z.infer<typeof shortAnswerResponseQuestionSchema>
export type ShortAnswerInput = z.infer<typeof shortAnswerInputSchema>
export type ShortAnswerResponse = z.infer<typeof shortAnswerResponseSchema>
export type PlayShortAnswerQuestion = z.infer<typeof playShortAnswerQuestionSchema>
export type PlayShortAnswerResponse = z.infer<typeof playShortAnswerResponseSchema>
export type PlayShortAnswerCheckInput = z.infer<typeof playShortAnswerCheckInputSchema>
export type PlayShortAnswerCheckResponse = z.infer<typeof playShortAnswerCheckResponseSchema>
export type PlayShortAnswerFinishInput = z.infer<typeof playShortAnswerFinishInputSchema>
export type PlayShortAnswerFinishResponse = z.infer<typeof playShortAnswerFinishResponseSchema>
