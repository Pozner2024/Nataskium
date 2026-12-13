import { AppError } from '../../../shared/errors'

const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

export function folderNotFound(): AppError {
  return new AppError(NOT_FOUND_STATUS, 'Folder not found')
}

export function folderLimitReached(): AppError {
  return new AppError(CONFLICT_STATUS, 'Folder limit reached')
}
