import { AppError } from '../../../shared/errors'

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

export const wordSearchNotFound = (): AppError => new AppError(NOT_FOUND_STATUS, 'Word search not found')
export const wordSearchLimitReached = (): AppError => new AppError(CONFLICT_STATUS, 'Activity limit reached')
export const unknownGroup = (): AppError => new AppError(BAD_REQUEST_STATUS, 'Unknown group')
