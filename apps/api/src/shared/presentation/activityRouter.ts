import { quizIdSchema } from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { z } from 'zod'
import type { ActivitySettings, ImageUrl, StoredActivity, UngradedActivitySettings } from '../application'
import type { AppError } from '../errors'
import type { RateLimiter } from '../middleware'
import { readJsonBody } from '../utils'
import { readActivityRevision, setActivityRevision } from '../utils/activityRevision'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type ActivityRouterAccess = {
  requireAuth: MiddlewareHandler
  // Одни экземпляры на все типы: квота учителя общая. write — на POST, PATCH и DELETE; create — дополнительно на POST
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

export type ActivityRouterDeps<Input, Stored> = ActivityRouterAccess & {
  get: (teacherId: string, id: string) => Promise<Stored>
  create: (teacherId: string, input: Input) => Promise<Stored>
  update: (teacherId: string, id: string, input: Input, expectedRevision?: Date) => Promise<Stored>
  remove: (teacherId: string, id: string) => Promise<void>
  inputSchema: z.ZodType<Input>
  notFound: () => AppError
  toResponse: (activity: Stored) => object
}

// Поля перечислены явно: служебные поля сохранённого задания в ответ не попадают
function commonFields(activity: Omit<StoredActivity<UngradedActivitySettings>, 'createdAt'>) {
  return {
    id: activity.id,
    title: activity.title,
    shareToken: activity.shareToken,
    joinCode: activity.joinCode,
    ...(activity.hiddenFromLibrary ? { hiddenFromLibrary: true } : {}),
    showAnswers: activity.showAnswers,
    gradingScale: activity.gradingScale,
    group: activity.group,
    timer: activity.timer,
    introTheme: activity.introTheme,
    updatedAt: activity.updatedAt.toISOString(),
  }
}

export function activityResponseSettings(activity: Omit<StoredActivity<ActivitySettings>, 'createdAt'>) {
  return { ...commonFields(activity), customGradingScale: activity.customGradingScale }
}

// Для типов, у которых не бывает оценки: без собственной шкалы
export function activityResponseUngraded(
  activity: StoredActivity<UngradedActivitySettings & { showAnswers: false; gradingScale: null }>,
) {
  const { showAnswers, gradingScale } = activity
  return { ...commonFields(activity), showAnswers, gradingScale, createdAt: activity.createdAt.toISOString() }
}

export function imageUrlOf(imageUrl: ImageUrl, imageId: string | null): string | null {
  return imageId === null ? null : imageUrl(imageId)
}

export function activityResponseBase(activity: StoredActivity<ActivitySettings>) {
  return { ...activityResponseSettings(activity), createdAt: activity.createdAt.toISOString() }
}

export function makeActivityRouter<Input, Stored extends { id: string; updatedAt: Date }>(deps: ActivityRouterDeps<Input, Stored>) {
  const router = new Hono()
  // После requireAuth: ключ — teacherId из проверенного токена
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  // Невалидный id — тот же 404, что и чужое задание: по ответу не отличить
  function parseId(raw: string): string {
    const parsed = quizIdSchema.safeParse(raw)
    if (!parsed.success) throw deps.notFound()
    return parsed.data
  }

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, deps.inputSchema)
    const activity = await deps.create(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(deps.toResponse(activity), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.get(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(deps.toResponse(activity))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, deps.inputSchema)
    const activity = await deps.update(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(deps.toResponse(activity))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.remove(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
