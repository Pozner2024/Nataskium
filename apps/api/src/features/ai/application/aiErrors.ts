import { AppError } from '../../../shared/errors'

const BAD_GATEWAY_STATUS = 502
const SERVICE_UNAVAILABLE_STATUS = 503

export function aiInvalidOutput(): AppError {
  return new AppError(BAD_GATEWAY_STATUS, 'AI returned an invalid response')
}

export function aiUnavailable(): AppError {
  return new AppError(SERVICE_UNAVAILABLE_STATUS, 'AI generation is temporarily unavailable')
}
