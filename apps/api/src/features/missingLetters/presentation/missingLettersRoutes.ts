import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type MissingLettersInput,
  type MissingLettersResponse,
  type MissingLettersResponseContent,
  missingLettersInputSchema,
  quizIdSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { missingLettersNotFound } from '../application/missingLettersErrors'
import type { StoredMissingLetters } from '../types'

export const MISSING_LETTERS_ROUTES_BASE_PATH = '/api/missing-letters'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type MissingLettersRouterDeps = {
  getMissingLetters: (teacherId: string, id: string) => Promise<StoredMissingLetters>
  createMissingLetters: (teacherId: string, input: MissingLettersInput) => Promise<StoredMissingLetters>
  updateMissingLetters: (teacherId: string, id: string, input: MissingLettersInput, expectedRevision?: Date) => Promise<StoredMissingLetters>
  deleteMissingLetters: (teacherId: string, id: string) => Promise<void>
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = MissingLettersRouterDeps['imageUrl']
const urlOf = (imageUrl: ImageUrl, imageId: string | null) => (imageId === null ? null : imageUrl(imageId))

function toResponseContent(activity: StoredMissingLetters, imageUrl: ImageUrl): MissingLettersResponseContent {
  if (activity.content.format === 'text') {
    return activity.content
  }
  return {
    format: 'words',
    answerMode: activity.content.answerMode,
    items: activity.content.items.map((item) => ({
      word: item.word,
      hint: item.hint,
      imageId: item.imageId,
      imageUrl: urlOf(imageUrl, item.imageId),
      gaps: item.gaps,
    })),
  }
}

function toMissingLettersResponse(activity: StoredMissingLetters, imageUrl: ImageUrl): MissingLettersResponse {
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
    content: toResponseContent(activity, imageUrl),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw missingLettersNotFound()
  return parsed.data
}

export function makeMissingLettersRouter(deps: MissingLettersRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, missingLettersInputSchema)
    const activity = await deps.createMissingLetters(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toMissingLettersResponse(activity, deps.imageUrl), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getMissingLetters(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toMissingLettersResponse(activity, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, missingLettersInputSchema)
    const activity = await deps.updateMissingLetters(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toMissingLettersResponse(activity, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteMissingLetters(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
