import { IncomingMessage, ServerResponse } from 'node:http'
import type { Context, MiddlewareHandler } from 'hono'
import { ServiceBusyError } from '../errors'
import { makeConcurrencySlots } from '../utils'

const BUSY_RETRY_AFTER_SECONDS = 5

export type BodyReceptionLimits = {
  // Тело должно прийти целиком за это время, иначе соединение закрывается
  timeoutMs: number
  // Одновременно принимаемые тела: на весь сервер и с одного адреса
  concurrent: { total: number; perIp: number }
}

type BodyReceptionDeps = BodyReceptionLimits & {
  clientIp: (c: Context) => string
  // Маршруты со своим лимитом времени и слотами
  isExempt: (c: Context) => boolean
}

// Недосланное тело держит до 160 КБ памяти, а Node ждёт его 5 минут. Лимиты запросов тут не помогают:
// тело без Content-Length bodyLimit читает раньше них. Поэтому эта проверка стоит перед bodyLimit
export function makeBodyReceptionGuard(deps: BodyReceptionDeps): MiddlewareHandler {
  const slots = makeConcurrencySlots({ total: deps.concurrent.total, perKey: deps.concurrent.perIp })

  return async (c, next) => {
    const incoming: unknown = c.env?.incoming
    const outgoing: unknown = c.env?.outgoing
    if (!(incoming instanceof IncomingMessage) || !hasBody(incoming) || deps.isExempt(c)) return next()

    const release = slots.tryAcquire(deps.clientIp(c))
    if (release === null) throw new ServiceBusyError(BUSY_RETRY_AFTER_SECONDS)

    const timer = setTimeout(() => incoming.destroy(), deps.timeoutMs)
    const finish = () => {
      clearTimeout(timer)
      release()
    }
    // end — тело пришло целиком, close — обрыв соединения
    incoming.once('end', finish)
    incoming.once('close', finish)
    // Ответ ушёл раньше тела (401, 404, 429): у недосланного тела close не приходит, и место держалось бы до таймера.
    // Таймер остаётся: он закроет соединение, если тело так и не дойдёт
    if (outgoing instanceof ServerResponse) outgoing.once('close', release)
    return next()
  }
}

function hasBody(incoming: IncomingMessage): boolean {
  if (incoming.headers['transfer-encoding'] !== undefined) return true
  return Number(incoming.headers['content-length'] ?? 0) > 0
}
