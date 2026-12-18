import { AppError } from '../errors'

const PRECONDITION_FAILED_STATUS = 412

export async function requireActivityUpdate<T>(
  updated: T | null,
  expectedRevision: Date | undefined,
  findOwned: () => Promise<T | null>,
  notFound: () => AppError,
): Promise<T> {
  if (updated !== null) return updated
  if (expectedRevision !== undefined && await findOwned() !== null) {
    throw new AppError(PRECONDITION_FAILED_STATUS, 'Activity was updated')
  }
  throw notFound()
}
