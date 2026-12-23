import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import type { QuizResult } from '../grading'
import { activityKindSchema } from './activity'
import { customGradingScaleResponseSchema, gradingScaleValueSchema } from './customGradingScale'
import { folderIdSchema } from './folder'
import { introThemeKeySchema } from './introTheme'
import { libraryNumberSchema, libraryThumbnailSchema } from './library'
import {
  imageIdSchema,
  joinCodeSchema,
  optionSchema,
  optionsSchema,
  quizBaseSettingsSchema,
  quizIdSchema,
  quizTimerSchema,
  shareTokenSchema,
} from './quiz'

// Формы ответов /api/quizzes/* и /api/play/*: API выводит из них типы, фронтенд разбирает ими ответ

// Список кабинета показывает задания всех типов
export const quizSummarySchema = z.object({
  id: quizIdSchema,
  type: activityKindSchema,
  title: z.string(),
  questionCount: z.number().int().min(0),
  gradingScale: gradingScaleValueSchema.nullable(),
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  publicNumber: libraryNumberSchema.optional(),
  introTheme: introThemeKeySchema,
  folderId: folderIdSchema.nullable(),
  // null — у задания нет содержимого или его начало не прошло схему
  thumbnail: libraryThumbnailSchema.nullable(),
})

export const quizListResponseSchema = z.object({
  quizzes: z.array(quizSummarySchema),
})

export const trashedQuizSummarySchema = quizSummarySchema.extend({
  deletedAt: z.iso.datetime(),
})

export const TRASH_PAGE_SIZE = 24
export const trashCursorSchema = z.object({
  deletedAt: z.iso.datetime(),
  id: quizIdSchema,
})
export type TrashCursor = z.infer<typeof trashCursorSchema>

export const trashedQuizListResponseSchema = z.object({
  quizzes: z.array(trashedQuizSummarySchema),
  nextCursor: trashCursorSchema.nullable(),
})

// Только http(s): адрес картинки строит сервер, а javascript:/data: не должны пройти ни в какой приёмник
const imageUrlSchema = z.url({ protocol: /^https?$/ }).nullable()

const quizResponseQuestionSchema = z.object({
  text: z.string(),
  imageId: imageIdSchema.nullable(),
  imageUrl: imageUrlSchema,
  options: optionsSchema(optionSchema.extend({ imageId: imageIdSchema.nullable(), imageUrl: imageUrlSchema })),
})

export const quizResponseSchema = z.object({
  quiz: quizBaseSettingsSchema.extend({
    id: quizIdSchema,
    shareToken: shareTokenSchema,
    joinCode: joinCodeSchema,
    updatedAt: z.iso.datetime().optional(),
    shuffleQuestions: z.boolean().optional(),
    customGradingScale: customGradingScaleResponseSchema,
    // Сервер всегда присылает таймер, поэтому здесь он обязателен (без default из quizBaseSettingsSchema)
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    questions: z.array(quizResponseQuestionSchema),
  }),
})

// Для ученика: без isCorrect, только число верных ответов в вопросе
export const playQuizResponseSchema = z.object({
  type: z.literal('quiz'),
  ...playSwitchMetaShape,
  quiz: z.object({
    title: z.string(),
    showAnswers: z.boolean(),
    shuffleQuestions: z.boolean().optional(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    questions: z.array(
      z.object({
        text: z.string(),
        imageUrl: imageUrlSchema,
        options: z.array(z.object({ text: z.string(), imageUrl: imageUrlSchema })),
        selectCount: z.number().int().min(1),
      }),
    ),
  }),
})

export const playCheckResponseSchema = z.object({
  correct: z.array(z.number().int().min(0)),
})

export const quizResultSchema = z.object({
  percent: z.number(),
  grade: z.string().nullable(),
  gradeTranslation: z.enum(['pass', 'fail']).optional(),
  correctCount: z.number().int().min(0),
  partialCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
}) satisfies z.ZodType<QuizResult>

export const playFinishResponseSchema = z.object({
  result: quizResultSchema,
})

export const imageUploadResponseSchema = z.object({
  image: z.object({ id: imageIdSchema, url: z.url({ protocol: /^https?$/ }) }),
})

export type QuizSummary = z.infer<typeof quizSummarySchema>
export type QuizListResponse = z.infer<typeof quizListResponseSchema>
export type TrashedQuizSummary = z.infer<typeof trashedQuizSummarySchema>
export type TrashedQuizListResponse = z.infer<typeof trashedQuizListResponseSchema>
export type QuizResponse = z.infer<typeof quizResponseSchema>
export type PlayQuizResponse = z.infer<typeof playQuizResponseSchema>
export type PlayCheckResponse = z.infer<typeof playCheckResponseSchema>
export type PlayFinishResponse = z.infer<typeof playFinishResponseSchema>
export type ImageUploadResponse = z.infer<typeof imageUploadResponseSchema>
