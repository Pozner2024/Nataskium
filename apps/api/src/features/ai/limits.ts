const MS_PER_MINUTE = 60 * 1000
const MS_PER_DAY = 24 * 60 * 60 * 1000

// Лимиты ИИ-генерации: защита бюджета API-провайдера и от двойных кликов/спама
export const AI_LIMITS = {
  perTeacherMinute: { max: 3, windowMs: MS_PER_MINUTE },
  perTeacherDay: { max: 20, windowMs: MS_PER_DAY },
  globalDay: { max: 200, windowMs: MS_PER_DAY },
  concurrent: { total: 4, perTeacher: 1 },
  busyRetryAfterSeconds: 5,
  maxTrackedKeys: 100_000,
} as const
