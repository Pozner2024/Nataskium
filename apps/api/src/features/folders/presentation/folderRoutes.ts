import {
  type FolderInput,
  type FolderListResponse,
  type FolderResponse,
  type FolderSummary,
  folderIdSchema,
  folderInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { folderNotFound } from '../application/folderErrors'

export const FOLDER_ROUTES_BASE_PATH = '/api/folders'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type FolderRouterDeps = {
  listFolders: (teacherId: string) => Promise<FolderSummary[]>
  createFolder: (teacherId: string, input: FolderInput) => Promise<FolderSummary>
  renameFolder: (teacherId: string, id: string, input: FolderInput) => Promise<FolderSummary>
  deleteFolder: (teacherId: string, id: string) => Promise<void>
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter }
}

function parseFolderId(raw: string): string {
  const parsed = folderIdSchema.safeParse(raw)
  if (!parsed.success) throw folderNotFound()
  return parsed.data
}

export function makeFolderRouter(deps: FolderRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.get('/', readLimit, async (c) => {
    const response: FolderListResponse = { folders: await deps.listFolders(c.get('teacherId')) }
    c.header('Cache-Control', 'private, no-store')
    return c.json(response)
  })

  router.post('/', writeLimit, async (c) => {
    const input = await readJsonBody(c, folderInputSchema)
    const response: FolderResponse = { folder: await deps.createFolder(c.get('teacherId'), input) }
    return c.json(response, CREATED_STATUS)
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseFolderId(c.req.param('id'))
    const input = await readJsonBody(c, folderInputSchema)
    const response: FolderResponse = { folder: await deps.renameFolder(c.get('teacherId'), id, input) }
    return c.json(response)
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteFolder(c.get('teacherId'), parseFolderId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
