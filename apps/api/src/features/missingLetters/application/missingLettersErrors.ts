import { UNKNOWN_IMAGE_REASON } from '@nataskium/shared/schemas'
import { AppError } from '../../../shared/errors'

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const SERVICE_UNAVAILABLE_STATUS = 503

export const missingLettersNotFound = (): AppError => new AppError(NOT_FOUND_STATUS, 'Activity not found')
export const missingLettersLimitReached = (): AppError => new AppError(CONFLICT_STATUS, 'Quiz limit reached')
export const unknownGroup = (): AppError => new AppError(BAD_REQUEST_STATUS, 'Unknown group')
export const unknownImage = (): AppError => new AppError(BAD_REQUEST_STATUS, UNKNOWN_IMAGE_REASON)
export const duplicateImage = (): AppError => new AppError(BAD_REQUEST_STATUS, 'Image is used more than once')
export const imageStorageUnavailable = (): AppError => new AppError(SERVICE_UNAVAILABLE_STATUS, 'Image storage is unavailable')
