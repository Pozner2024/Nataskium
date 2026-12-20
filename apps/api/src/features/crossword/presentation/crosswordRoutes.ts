import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import { type CrosswordInput, type CrosswordResponse, crosswordInputSchema, quizIdSchema } from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { crosswordNotFound } from '../application/crosswordErrors'
import type { StoredCrossword } from '../types'

export const CROSSWORD_ROUTES_BASE_PATH = '/api/crossword'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type CrosswordRouterDeps = {
  getCrossword: (teacherId: string, id: string) => Promise<StoredCrossword>
  createCrossword: (teacherId: string, input: CrosswordInput) => Promise<StoredCrossword>
  updateCrossword: (teacherId: string, id: string, input: CrosswordInput, expectedRevision?: Date) => Promise<StoredCrossword>
  deleteCrossword: (teacherId: string, id: string) => Promise<void>
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

function toCrosswordResponse(activity: StoredCrossword): CrosswordResponse {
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
    content: activity.content,
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw crosswordNotFound()
  return parsed.data
}

export function makeCrosswordRouter(deps: CrosswordRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, crosswordInputSchema)
    const activity = await deps.createCrossword(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toCrosswordResponse(activity), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getCrossword(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toCrosswordResponse(activity))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, crosswordInputSchema)
    const activity = await deps.updateCrossword(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toCrosswordResponse(activity))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteCrossword(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
