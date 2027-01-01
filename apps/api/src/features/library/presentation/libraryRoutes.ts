// Публичная библиотека: чтение без аккаунта, все маршруты под лимитом по IP; «Взять себе» — только под Bearer.
// Поисковые запросы и номера не логируются
import {
  type ActivityKind,
  type LibraryGroupsResponse,
  type LibraryListQuery,
  type LibraryListResponse,
  type LibraryTakeResponse,
  libraryListQuerySchema,
  libraryTakeInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { ValidationError } from '../../../shared/errors'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { libraryNotFound } from '../application/libraryErrors'
import { parseLibraryNumber } from './parseLibraryNumber'

export const LIBRARY_ROUTES_BASE_PATH = '/api/library'

const CREATED_STATUS = 201

export type LibraryRouterDeps = {
  listLibraryGroups: () => Promise<LibraryGroupsResponse>
  listLibraryQuizzes: (query: LibraryListQuery) => Promise<LibraryListResponse>
  takeLibraryQuiz: (teacherId: string, number: number, targetType?: ActivityKind) => Promise<LibraryTakeResponse>
  requireAuth: MiddlewareHandler
  clientIp: (c: Context) => string
  limiters: {
    groups: RateLimiter
    list: RateLimiter
    search: RateLimiter
    takePerIp: RateLimiter
    takePerTeacher: RateLimiter
    takePerTeacherDay: RateLimiter
  }
}

function parseListQuery(c: Context): LibraryListQuery {
  const result = libraryListQuerySchema.safeParse(c.req.query())
  if (result.success) return result.data
  throw new ValidationError(result.error.issues.map((issue) => ({ path: issue.path.map(String), message: issue.message })))
}

async function readOptionalTakeTargetType(c: Context): Promise<ActivityKind | undefined> {
  const contentType = c.req.header('Content-Type')
  const contentLength = c.req.header('Content-Length')
  if (contentLength === '0') return undefined
  if (contentType === undefined || !contentType.toLowerCase().includes('application/json')) return undefined
  const body = await readJsonBody(c, libraryTakeInputSchema)
  return body.targetType
}

export function makeLibraryRouter(deps: LibraryRouterDeps) {
  const router = new Hono()
  const byIp = deps.clientIp
  const byTeacher = (c: Context): string => c.get('teacherId')
  const searchLimit = deps.limiters.search.middleware(byIp)
  const limitSearch: MiddlewareHandler = (c, next) => (c.req.query('q') === undefined ? next() : searchLimit(c, next))

  router.get('/groups', deps.limiters.groups.middleware(byIp), async (c) => c.json(await deps.listLibraryGroups()))

  router.get('/', deps.limiters.list.middleware(byIp), limitSearch, async (c) =>
    c.json(await deps.listLibraryQuizzes(parseListQuery(c))),
  )

  // Лимит по IP раньше проверки токена: неавторизованный поток не должен доходить до верификации
  router.post(
    '/:number/take',
    deps.limiters.takePerIp.middleware(byIp),
    deps.requireAuth,
    deps.limiters.takePerTeacher.middleware(byTeacher),
    deps.limiters.takePerTeacherDay.middleware(byTeacher),
    async (c) => {
      const targetType = await readOptionalTakeTargetType(c)
      const response = await deps.takeLibraryQuiz(
        c.get('teacherId'),
        parseLibraryNumber(c.req.param('number'), libraryNotFound),
        targetType,
      )
      return c.json(response, CREATED_STATUS)
    },
  )

  return router
}
