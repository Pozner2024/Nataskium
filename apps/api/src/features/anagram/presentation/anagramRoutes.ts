import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import { type AnagramInput, type AnagramResponse, anagramInputSchema, quizIdSchema } from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { anagramNotFound } from '../application/anagramErrors'
import type { StoredAnagram } from '../types'

export const ANAGRAM_ROUTES_BASE_PATH = '/api/anagram'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type AnagramRouterDeps = {
  getAnagram: (teacherId: string, id: string) => Promise<StoredAnagram>
  createAnagram: (teacherId: string, input: AnagramInput) => Promise<StoredAnagram>
  updateAnagram: (teacherId: string, id: string, input: AnagramInput, expectedRevision?: Date) => Promise<StoredAnagram>
  deleteAnagram: (teacherId: string, id: string) => Promise<void>
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

function toAnagramResponse(activity: StoredAnagram): AnagramResponse {
  return {
    id: activity.id,
    title: activity.title,
    shareToken: activity.shareToken,
    joinCode: activity.joinCode,
    ...(activity.hiddenFromLibrary ? { hiddenFromLibrary: true } : {}),
    showAnswers: activity.showAnswers,
    shuffleQuestions: activity.shuffleQuestions,
    gradingScale: activity.gradingScale,
    customGradingScale: activity.customGradingScale,
    group: activity.group,
    timer: activity.timer,
    introTheme: activity.introTheme,
    items: activity.items.map((item) => ({ word: item.word, hint: item.hint })),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw anagramNotFound()
  return parsed.data
}

export function makeAnagramRouter(deps: AnagramRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, anagramInputSchema)
    const activity = await deps.createAnagram(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toAnagramResponse(activity), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getAnagram(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toAnagramResponse(activity))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, anagramInputSchema)
    const activity = await deps.updateAnagram(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toAnagramResponse(activity))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteAnagram(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
