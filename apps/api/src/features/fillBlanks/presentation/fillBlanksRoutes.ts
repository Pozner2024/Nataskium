import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
// Кабинет учителя, заполнение пропусков: все маршруты под requireAuth и общими с викторинами лимитами на учителя.
// Список — общий GET /api/quizzes. Владелец проверяется в каждом use-case
import { type FillBlanksInput, type FillBlanksResponse, fillBlanksInputSchema, quizIdSchema } from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { fillBlanksNotFound } from '../application/fillBlanksErrors'
import type { StoredFillBlanks } from '../types'

export const FILL_BLANKS_ROUTES_BASE_PATH = '/api/fill-blanks'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type FillBlanksRouterDeps = {
  getFillBlanks: (teacherId: string, id: string) => Promise<StoredFillBlanks>
  createFillBlanks: (teacherId: string, input: FillBlanksInput) => Promise<StoredFillBlanks>
  updateFillBlanks: (teacherId: string, id: string, input: FillBlanksInput, expectedRevision?: Date) => Promise<StoredFillBlanks>
  deleteFillBlanks: (teacherId: string, id: string) => Promise<void>
  requireAuth: MiddlewareHandler
  // Те же экземпляры, что у викторин: квота учителя общая. write — на POST, PATCH и DELETE; create — дополнительно на POST
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

// Явная сборка: teacherId, isPublic, publicNumber и прочие служебные поля в ответ не попадают
function toFillBlanksResponse(activity: StoredFillBlanks): FillBlanksResponse {
  return {
    id: activity.id,
    title: activity.title,
    shareToken: activity.shareToken,
    joinCode: activity.joinCode,
    ...(activity.hiddenFromLibrary ? { hiddenFromLibrary: true } : {}),
    showAnswers: activity.showAnswers,
    gradingScale: activity.gradingScale,
    customGradingScale: activity.customGradingScale,
    group: activity.group,
    timer: activity.timer,
    introTheme: activity.introTheme,
    segments: [...activity.segments],
    blanks: [...activity.blanks],
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

// Невалидный id — тот же 404, что и чужое задание: по ответу не отличить
function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw fillBlanksNotFound()
  return parsed.data
}

export function makeFillBlanksRouter(deps: FillBlanksRouterDeps) {
  const router = new Hono()
  // После requireAuth: ключ — teacherId из проверенного токена
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, fillBlanksInputSchema)
    const activity = await deps.createFillBlanks(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toFillBlanksResponse(activity), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getFillBlanks(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toFillBlanksResponse(activity))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, fillBlanksInputSchema)
    const activity = await deps.updateFillBlanks(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toFillBlanksResponse(activity))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteFillBlanks(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
