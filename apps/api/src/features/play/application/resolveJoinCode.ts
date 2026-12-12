import type { PlayResolveCodeInput, PlayResolveCodeResponse } from '@nataskium/shared/schemas'
import { RateLimitedError } from '../../../shared/errors'
import type { RateLimiter } from '../../../shared/middleware'
import type { PlayJoinCodeSource } from '../types'
import { playQuizNotFound } from './playErrors'

export type ResolveJoinCodeDeps = {
  quizzes: PlayJoinCodeSource
  failureLimiter: RateLimiter
}

// Лимит на неудачные попытки (404) резервируется до запроса в БД: при успехе или сбое БД слот возвращается,
// чтобы класс за школьным NAT мог свободно ввести верный код, а перебор упирался в 429
export function makeResolveJoinCode(deps: ResolveJoinCodeDeps) {
  return async function resolveJoinCode(ip: string, input: PlayResolveCodeInput): Promise<PlayResolveCodeResponse> {
    const reservation = deps.failureLimiter.reserve(ip)
    if (!reservation.allowed) throw new RateLimitedError(reservation.retryAfterSeconds)

    let shareToken: string | null
    try {
      shareToken = await deps.quizzes.findShareTokenByJoinCode(input.code)
    } catch (error) {
      reservation.release()
      throw error
    }

    if (shareToken === null) throw playQuizNotFound()
    reservation.release()
    return { shareToken }
  }
}
