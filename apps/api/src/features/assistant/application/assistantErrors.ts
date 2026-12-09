import { AppError } from '../../../shared/errors'

const BAD_GATEWAY_STATUS = 502
const SERVICE_UNAVAILABLE_STATUS = 503

export function assistantInvalidOutput(): AppError {
  return new AppError(BAD_GATEWAY_STATUS, 'Assistant returned an invalid response')
}

export function assistantUnavailable(): AppError {
  return new AppError(SERVICE_UNAVAILABLE_STATUS, 'Assistant is temporarily unavailable')
}
