import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type WordSearchInput,
  type WordSearchResponse,
  quizIdSchema,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { wordSearchNotFound } from '../application/wordSearchErrors'
import type { StoredWordSearch } from '../types'

export const WORD_SEARCH_ROUTES_BASE_PATH = '/api/word-search'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type WordSearchRouterDeps = {
  getWordSearch: (teacherId: string, id: string) => Promise<StoredWordSearch>
  createWordSearch: (teacherId: string, input: WordSearchInput) => Promise<StoredWordSearch>
  updateWordSearch: (teacherId: string, id: string, input: WordSearchInput, expectedRevision?: Date) => Promise<StoredWordSearch>
  deleteWordSearch: (teacherId: string, id: string) => Promise<void>
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

function toWordSearchResponse(activity: StoredWordSearch): WordSearchResponse {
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
  if (!parsed.success) throw wordSearchNotFound()
  return parsed.data
}

export function makeWordSearchRouter(deps: WordSearchRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, wordSearchInputSchema)
    const activity = await deps.createWordSearch(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toWordSearchResponse(activity), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getWordSearch(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toWordSearchResponse(activity))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, wordSearchInputSchema)
    const activity = await deps.updateWordSearch(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toWordSearchResponse(activity))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteWordSearch(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
