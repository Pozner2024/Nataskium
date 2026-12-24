import { IncomingMessage, ServerResponse } from 'node:http'
import type { Context, MiddlewareHandler } from 'hono'
import { ServiceBusyError } from '../errors'
import { makeConcurrencySlots } from '../utils'

const BUSY_RETRY_AFTER_SECONDS = 5
// Чуть больше DRAIN_TIMEOUT_MS (500 мс) в @hono/node-server: обычное небольшое тело успеет дочитаться,
// а недосланное на раннем ответе (401, 404, 429) закроется без 30-секундного удержания слота
const EARLY_RESPONSE_TIMEOUT_MS = 600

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

    let timer = setTimeout(() => incoming.destroy(), deps.timeoutMs)
    const finish = () => {
      clearTimeout(timer)
      release()
    }
    // end — тело пришло целиком, close — обрыв соединения
    incoming.once('end', finish)
    incoming.once('close', finish)
    // Ответ ушёл раньше тела (401, 404, 429 или GET/HEAD с телом): слот не освобождаем, пока соединение живо.
    // GET/HEAD адаптер не дренирует вовсе — закрываем сразу после отправки ответа; остальные — по короткому таймеру
    if (outgoing instanceof ServerResponse) {
      outgoing.once('close', () => {
        if (incoming.readableEnded || incoming.destroyed) return
        if (incoming.method === 'GET' || incoming.method === 'HEAD') {
          setImmediate(() => {
            if (!incoming.readableEnded && !incoming.destroyed) incoming.destroy()
          })
          return
        }
        if (EARLY_RESPONSE_TIMEOUT_MS < deps.timeoutMs) {
          clearTimeout(timer)
          timer = setTimeout(() => incoming.destroy(), EARLY_RESPONSE_TIMEOUT_MS)
        }
      })
    }
    return next()
  }
}

function hasBody(incoming: IncomingMessage): boolean {
  if (incoming.headers['transfer-encoding'] !== undefined) return true
  return Number(incoming.headers['content-length'] ?? 0) > 0
}
