import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
// Кабинет учителя: все маршруты под requireAuth и лимитами на учителя, владелец проверяется в каждом use-case
import {
  type ActivityStatsResponse,
  type CompatibleTemplatesResponse,
  type ConvertActivityInput,
  type ConvertActivityResponse,
  type MoveQuizToFolderInput,
  type QuizInput,
  type QuizListResponse,
  type QuizResponse,
  type QuizSummary,
  type TrashedQuizListResponse,
  type TrashCursor,
  trashCursorSchema,
  convertActivityInputSchema,
  moveQuizToFolderSchema,
  quizIdSchema,
  quizWriteInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { ValidationError } from '../../../shared/errors'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { quizNotFound } from '../application/quizErrors'
import type { StoredQuiz } from '../types'

export const QUIZ_ROUTES_BASE_PATH = '/api/quizzes'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type QuizRouterDeps = {
  listQuizzes: (teacherId: string) => Promise<QuizSummary[]>
  listTrashedQuizzes: (teacherId: string, cursor?: TrashCursor) => Promise<TrashedQuizListResponse>
  getQuiz: (teacherId: string, id: string) => Promise<StoredQuiz>
  createQuiz: (teacherId: string, input: QuizInput) => Promise<StoredQuiz>
  updateQuiz: (teacherId: string, id: string, input: QuizInput, expectedRevision?: Date) => Promise<StoredQuiz>
  deleteQuiz: (teacherId: string, id: string) => Promise<void>
  restoreQuiz: (teacherId: string, id: string) => Promise<void>
  permanentDeleteQuiz: (teacherId: string, id: string) => Promise<void>
  moveQuizToFolder: (teacherId: string, id: string, input: MoveQuizToFolderInput) => Promise<void>
  getQuizStats?: (teacherId: string, id: string) => Promise<ActivityStatsResponse>
  resetQuizStats?: (teacherId: string, id: string) => Promise<void>
  getCompatibleTemplates?: (teacherId: string, id: string) => Promise<CompatibleTemplatesResponse>
  convertQuiz?: (teacherId: string, id: string, input: ConvertActivityInput) => Promise<ConvertActivityResponse>
  // null — хранилище не настроено
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  // write — общий на POST, PATCH и DELETE; create — дополнительно на POST
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = QuizRouterDeps['imageUrl']

const urlOf = (imageUrl: ImageUrl, imageId: string | null) => (imageId === null ? null : imageUrl(imageId))

// Адрес картинки строит сервер из id: клиент присылает только imageId
function toQuizResponse(quiz: StoredQuiz, imageUrl: ImageUrl): QuizResponse {
  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      ...(quiz.hiddenFromLibrary ? { hiddenFromLibrary: true } : {}),
      showAnswers: quiz.showAnswers,
      shuffleQuestions: quiz.shuffleQuestions,
      gradingScale: quiz.gradingScale,
      customGradingScale: quiz.customGradingScale,
      group: quiz.group,
      timer: quiz.timer,
      introTheme: quiz.introTheme,
      questions: quiz.questions.map((question) => ({
        ...question,
        imageUrl: urlOf(imageUrl, question.imageId),
        options: question.options.map((option) => ({ ...option, imageUrl: urlOf(imageUrl, option.imageId) })),
      })),
      shareToken: quiz.shareToken,
      joinCode: quiz.joinCode,
      updatedAt: quiz.updatedAt.toISOString(),
    },
  }
}

// Невалидный id — тот же 404, что и чужая викторина: по ответу не отличить
function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw quizNotFound()
  return parsed.data
}

export function makeQuizRouter(deps: QuizRouterDeps) {
  const router = new Hono()
  // После requireAuth: ключ — teacherId из проверенного токена
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.get('/', readLimit, async (c) => {
    const response: QuizListResponse = { quizzes: await deps.listQuizzes(c.get('teacherId')) }
    c.header('Cache-Control', 'private, no-store')
    return c.json(response)
  })

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, quizWriteInputSchema)
    const quiz = await deps.createQuiz(c.get('teacherId'), input)
    setActivityRevision(c, quiz)
    return c.json(toQuizResponse(quiz, deps.imageUrl), CREATED_STATUS)
  })

  // Регистрируется до /:id, чтобы «trash» не перехватывался как id
  router.get('/trash', readLimit, async (c) => {
    const { deletedAt, id } = c.req.query()
    c.header('Cache-Control', 'private, no-store')
    if (deletedAt === undefined && id === undefined) {
      return c.json(await deps.listTrashedQuizzes(c.get('teacherId')))
    }
    const cursor = trashCursorSchema.safeParse({ deletedAt, id })
    if (!cursor.success) {
      throw new ValidationError(cursor.error.issues.map((issue) => ({ path: issue.path.map(String), message: issue.message })))
    }
    return c.json(await deps.listTrashedQuizzes(c.get('teacherId'), cursor.data))
  })

  router.post('/:id/restore', writeLimit, async (c) => {
    await deps.restoreQuiz(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  router.delete('/:id/permanent', writeLimit, async (c) => {
    await deps.permanentDeleteQuiz(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  router.patch('/:id/folder', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, moveQuizToFolderSchema)
    await deps.moveQuizToFolder(c.get('teacherId'), id, input)
    return c.body(null, NO_CONTENT_STATUS)
  })

  router.get('/:id/stats', readLimit, async (c) => {
    if (!deps.getQuizStats) throw quizNotFound()
    const stats = await deps.getQuizStats(c.get('teacherId'), parseId(c.req.param('id')))
    c.header('Cache-Control', 'private, no-store')
    return c.json(stats)
  })

  router.delete('/:id/stats', writeLimit, async (c) => {
    if (!deps.resetQuizStats) throw quizNotFound()
    await deps.resetQuizStats(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  router.get('/:id/compatible-templates', readLimit, async (c) => {
    if (!deps.getCompatibleTemplates) throw quizNotFound()
    const result = await deps.getCompatibleTemplates(c.get('teacherId'), parseId(c.req.param('id')))
    return c.json(result)
  })

  router.post('/:id/convert', writeLimit, createLimit, async (c) => {
    if (!deps.convertQuiz) throw quizNotFound()
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, convertActivityInputSchema)
    const created = await deps.convertQuiz(c.get('teacherId'), id, input)
    return c.json(created, CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const quiz = await deps.getQuiz(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, quiz)
    return c.json(toQuizResponse(quiz, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, quizWriteInputSchema)
    const quiz = await deps.updateQuiz(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, quiz)
    return c.json(toQuizResponse(quiz, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteQuiz(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
