import { AppError } from '../../../shared/errors'

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

export const crosswordNotFound = (): AppError => new AppError(NOT_FOUND_STATUS, 'Crossword not found')
export const crosswordLimitReached = (): AppError => new AppError(CONFLICT_STATUS, 'Activity limit reached')
export const unknownGroup = (): AppError => new AppError(BAD_REQUEST_STATUS, 'Unknown group')
