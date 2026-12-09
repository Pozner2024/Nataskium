const MS_PER_MINUTE = 60 * 1000
const MS_PER_HOUR = 60 * MS_PER_MINUTE
const MS_PER_DAY = 24 * MS_PER_HOUR

export const ASSISTANT_LIMITS = {
  perGuestMinute: { max: 20, windowMs: MS_PER_MINUTE },
  perGuestHour: { max: 5, windowMs: MS_PER_HOUR },
  guestGlobalDay: { max: 200, windowMs: MS_PER_DAY },
  perTeacherMinute: { max: 5, windowMs: MS_PER_MINUTE },
  perTeacherDay: { max: 25, windowMs: MS_PER_DAY },
  globalDay: { max: 1000, windowMs: MS_PER_DAY },
  concurrent: { total: 6, perCaller: 1 },
  busyRetryAfterSeconds: 3,
  maxTrackedKeys: 100_000,
} as const
