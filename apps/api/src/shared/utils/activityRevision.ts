import type { Context } from 'hono'
import { AppError } from '../errors'

const BAD_REQUEST_STATUS = 400
const PRECONDITION_FAILED_STATUS = 412
const PRECONDITION_REQUIRED_STATUS = 428
const REVISION_PATTERN = /^"([a-f\d-]+):(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)"$/i

export function setActivityRevision(c: Context, activity: { id: string; updatedAt: Date }): void {
  c.header('ETag', `"${activity.id}:${activity.updatedAt.toISOString()}"`)
  c.header('Cache-Control', 'private, no-store')
}

export function readActivityRevision(c: Context, id: string): Date {
  const header = c.req.header('If-Match')?.trim()
  if (!header || header === '*') {
    c.header('Cache-Control', 'no-store')
    throw new AppError(PRECONDITION_REQUIRED_STATUS, 'A specific activity revision is required')
  }
  const match = REVISION_PATTERN.exec(header)
  if (!match) throw new AppError(BAD_REQUEST_STATUS, 'Invalid activity revision')
  const [, revisionId, timestamp] = match
  const revision = new Date(timestamp!)
  if (!Number.isFinite(revision.getTime()) || revision.toISOString() !== timestamp) {
    throw new AppError(BAD_REQUEST_STATUS, 'Invalid activity revision')
  }
  if (revisionId !== id) throw new AppError(PRECONDITION_FAILED_STATUS, 'Activity was updated')
  return revision
}
