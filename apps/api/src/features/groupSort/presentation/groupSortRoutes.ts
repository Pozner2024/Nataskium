import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
// Кабинет учителя, сортировка по группам: все маршруты под requireAuth и общими с викторинами лимитами на учителя.
import { type GroupSortInput, type GroupSortResponse, groupSortInputSchema, quizIdSchema } from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { groupSortNotFound } from '../application/groupSortErrors'
import type { StoredGroupSort } from '../types'

export const GROUP_SORT_ROUTES_BASE_PATH = '/api/group-sort'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type GroupSortRouterDeps = {
  getGroupSort: (teacherId: string, id: string) => Promise<StoredGroupSort>
  createGroupSort: (teacherId: string, input: GroupSortInput) => Promise<StoredGroupSort>
  updateGroupSort: (teacherId: string, id: string, input: GroupSortInput, expectedRevision?: Date) => Promise<StoredGroupSort>
  deleteGroupSort: (teacherId: string, id: string) => Promise<void>
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

function toGroupSortResponse(activity: StoredGroupSort): GroupSortResponse {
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
    groups: activity.groups.map((group) => ({ name: group.name, items: [...group.items] })),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw groupSortNotFound()
  return parsed.data
}

export function makeGroupSortRouter(deps: GroupSortRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, groupSortInputSchema)
    const activity = await deps.createGroupSort(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toGroupSortResponse(activity), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getGroupSort(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toGroupSortResponse(activity))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, groupSortInputSchema)
    const activity = await deps.updateGroupSort(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toGroupSortResponse(activity))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteGroupSort(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
