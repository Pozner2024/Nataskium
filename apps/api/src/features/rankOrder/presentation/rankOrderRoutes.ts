import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type RankOrderInput,
  type RankOrderResponse,
  quizIdSchema,
  rankOrderInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { rankOrderNotFound } from '../application/rankOrderErrors'
import type { StoredRankOrder } from '../types'

export const RANK_ORDER_ROUTES_BASE_PATH = '/api/rank-order'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type RankOrderRouterDeps = {
  getRankOrder: (teacherId: string, id: string) => Promise<StoredRankOrder>
  createRankOrder: (teacherId: string, input: RankOrderInput) => Promise<StoredRankOrder>
  updateRankOrder: (teacherId: string, id: string, input: RankOrderInput, expectedRevision?: Date) => Promise<StoredRankOrder>
  deleteRankOrder: (teacherId: string, id: string) => Promise<void>
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = RankOrderRouterDeps['imageUrl']
const urlOf = (imageUrl: ImageUrl, imageId: string | null) => (imageId === null ? null : imageUrl(imageId))

function toRankOrderResponse(activity: StoredRankOrder, imageUrl: ImageUrl): RankOrderResponse {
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
    prompt: activity.prompt,
    startLabel: activity.startLabel,
    endLabel: activity.endLabel,
    items: activity.items.map((item) => ({
      text: item.text,
      imageId: item.imageId,
      imageUrl: urlOf(imageUrl, item.imageId),
    })),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw rankOrderNotFound()
  return parsed.data
}

export function makeRankOrderRouter(deps: RankOrderRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, rankOrderInputSchema)
    const activity = await deps.createRankOrder(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toRankOrderResponse(activity, deps.imageUrl), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getRankOrder(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toRankOrderResponse(activity, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, rankOrderInputSchema)
    const activity = await deps.updateRankOrder(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toRankOrderResponse(activity, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteRankOrder(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
