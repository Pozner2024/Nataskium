import type { ImageUploadResponse } from '@nataskium/shared/schemas'

export type { GradingScaleType, QuizResult } from '@nataskium/shared/grading'
export type {
  ActivityStatItem,
  ActivityStatsResponse,
  ImageUploadResponse,
  PlayActivityResponse,
  PlayCheckInput,
  PlayCheckResponse,
  PlayFinishInput,
  PlayFinishResponse,
  PlayQuizResponse,
  QuizInput,
  QuizListResponse,
  QuizQuestion,
  QuizResponse,
  QuizSummary,
  QuizTimer,
  TrashedQuizListResponse,
  TrashedQuizSummary,
} from '@nataskium/shared/schemas'

export type UploadedImage = ImageUploadResponse['image']
