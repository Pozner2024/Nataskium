import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type PuzzleInput,
  type PuzzleResponse,
  puzzleInputSchema,
  quizIdSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { imageStorageUnavailable, puzzleNotFound } from '../application/puzzleErrors'
import type { StoredPuzzle } from '../types'

export const PUZZLE_ROUTES_BASE_PATH = '/api/puzzles'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type PuzzleRouterDeps = {
  getPuzzle: (teacherId: string, id: string) => Promise<StoredPuzzle>
  createPuzzle: (teacherId: string, input: PuzzleInput) => Promise<StoredPuzzle>
  updatePuzzle: (teacherId: string, id: string, input: PuzzleInput, expectedRevision?: Date) => Promise<StoredPuzzle>
  deletePuzzle: (teacherId: string, id: string) => Promise<void>
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = PuzzleRouterDeps['imageUrl']

function toPuzzleResponse(activity: StoredPuzzle, imageUrl: ImageUrl): PuzzleResponse {
  const url = imageUrl(activity.content.imageId)
  if (url === null) throw imageStorageUnavailable()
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
    content: activity.content,
    imageUrl: url,
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw puzzleNotFound()
  return parsed.data
}

export function makePuzzleRouter(deps: PuzzleRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, puzzleInputSchema)
    const activity = await deps.createPuzzle(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toPuzzleResponse(activity, deps.imageUrl), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getPuzzle(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toPuzzleResponse(activity, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, puzzleInputSchema)
    const activity = await deps.updatePuzzle(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toPuzzleResponse(activity, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deletePuzzle(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
