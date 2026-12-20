import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type ShortAnswerInput,
  type ShortAnswerResponse,
  quizIdSchema,
  shortAnswerInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { shortAnswerNotFound } from '../application/shortAnswerErrors'
import type { StoredShortAnswer } from '../types'

export const SHORT_ANSWER_ROUTES_BASE_PATH = '/api/short-answer'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type ShortAnswerRouterDeps = {
  getShortAnswer: (teacherId: string, id: string) => Promise<StoredShortAnswer>
  createShortAnswer: (teacherId: string, input: ShortAnswerInput) => Promise<StoredShortAnswer>
  updateShortAnswer: (teacherId: string, id: string, input: ShortAnswerInput, expectedRevision?: Date) => Promise<StoredShortAnswer>
  deleteShortAnswer: (teacherId: string, id: string) => Promise<void>
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = ShortAnswerRouterDeps['imageUrl']
const urlOf = (imageUrl: ImageUrl, imageId: string | null) => (imageId === null ? null : imageUrl(imageId))

function toShortAnswerResponse(activity: StoredShortAnswer, imageUrl: ImageUrl): ShortAnswerResponse {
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
    questions: activity.questions.map((question) => ({
      text: question.text,
      imageId: question.imageId,
      imageUrl: urlOf(imageUrl, question.imageId),
      answers: question.answers,
    })),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw shortAnswerNotFound()
  return parsed.data
}

export function makeShortAnswerRouter(deps: ShortAnswerRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, shortAnswerInputSchema)
    const activity = await deps.createShortAnswer(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toShortAnswerResponse(activity, deps.imageUrl), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getShortAnswer(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toShortAnswerResponse(activity, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, shortAnswerInputSchema)
    const activity = await deps.updateShortAnswer(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toShortAnswerResponse(activity, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteShortAnswer(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
