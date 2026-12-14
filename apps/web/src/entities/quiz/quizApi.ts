import {
  activityStatsResponseSchema,
  quizListResponseSchema,
  quizResponseSchema,
  trashedQuizListResponseSchema,
} from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type {
  ActivityStatsResponse,
  QuizInput,
  QuizListResponse,
  QuizResponse,
  TrashedQuizListResponse,
} from './types'

// Маршруты кабинета /api/quizzes/*. Обновление токена при 401 делает вызывающий виджет
export const quizApi = {
  list: (accessToken: string): Promise<QuizListResponse> =>
    apiRequest('/quizzes', quizListResponseSchema, { method: 'GET', accessToken }),

  get: (id: string, accessToken: string): Promise<QuizResponse> =>
    apiRequest(`/quizzes/${encodeURIComponent(id)}`, quizResponseSchema, { method: 'GET', accessToken }),

  create: (input: QuizInput, accessToken: string): Promise<QuizResponse> =>
    apiRequest('/quizzes', quizResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: QuizInput, accessToken: string): Promise<QuizResponse> =>
    apiRequest(`/quizzes/${encodeURIComponent(id)}`, quizResponseSchema, { method: 'PATCH', body: input, accessToken }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/quizzes/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),

  listTrash: (accessToken: string): Promise<TrashedQuizListResponse> =>
    apiRequest('/quizzes/trash', trashedQuizListResponseSchema, { method: 'GET', accessToken }),

  restore: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/quizzes/${encodeURIComponent(id)}/restore`, { method: 'POST', accessToken }),

  removePermanent: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/quizzes/${encodeURIComponent(id)}/permanent`, { method: 'DELETE', accessToken }),

  moveToFolder: (id: string, folderId: string | null, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/quizzes/${encodeURIComponent(id)}/folder`, {
      method: 'PATCH',
      body: { folderId },
      accessToken,
    }),

  getStats: (id: string, accessToken: string): Promise<ActivityStatsResponse> =>
    apiRequest(`/quizzes/${encodeURIComponent(id)}/stats`, activityStatsResponseSchema, { method: 'GET', accessToken }),

  resetStats: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/quizzes/${encodeURIComponent(id)}/stats`, { method: 'DELETE', accessToken }),
}
