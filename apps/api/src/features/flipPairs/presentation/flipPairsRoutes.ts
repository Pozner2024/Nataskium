import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type FlipPairsInput,
  type FlipPairsResponse,
  flipPairsInputSchema,
  quizIdSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { flipPairsNotFound } from '../application/flipPairsErrors'
import type { StoredFlipPairs } from '../types'

export const FLIP_PAIRS_ROUTES_BASE_PATH = '/api/flip-pairs'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type FlipPairsRouterDeps = {
  getFlipPairs: (teacherId: string, id: string) => Promise<StoredFlipPairs>
  createFlipPairs: (teacherId: string, input: FlipPairsInput) => Promise<StoredFlipPairs>
  updateFlipPairs: (teacherId: string, id: string, input: FlipPairsInput, expectedRevision?: Date) => Promise<StoredFlipPairs>
  deleteFlipPairs: (teacherId: string, id: string) => Promise<void>
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = FlipPairsRouterDeps['imageUrl']
const urlOf = (imageUrl: ImageUrl, imageId: string | null) => (imageId === null ? null : imageUrl(imageId))

function toFlipPairsResponse(activity: StoredFlipPairs, imageUrl: ImageUrl): FlipPairsResponse {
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
    cards: activity.cards.map((card) => ({
      text: card.text,
      imageId: card.imageId,
      imageUrl: urlOf(imageUrl, card.imageId),
    })),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw flipPairsNotFound()
  return parsed.data
}

export function makeFlipPairsRouter(deps: FlipPairsRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, flipPairsInputSchema)
    const activity = await deps.createFlipPairs(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toFlipPairsResponse(activity, deps.imageUrl), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getFlipPairs(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toFlipPairsResponse(activity, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, flipPairsInputSchema)
    const activity = await deps.updateFlipPairs(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toFlipPairsResponse(activity, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteFlipPairs(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
