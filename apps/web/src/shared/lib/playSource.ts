import { type ActivityKind, libraryNumberSchema, shareTokenSchema } from '@nataskium/shared/schemas'
import { ApiError, apiRequest, type ResponseSchema } from '../api'

const UNAUTHORIZED_STATUS = 401
const NOT_FOUND_STATUS = 404

export type PlayAuthorize = <T>(request: (accessToken: string) => Promise<T>) => Promise<T>

// Откуда игра берёт задание: по ссылке учителя (shareToken) или из библиотеки по публичному номеру.
// shareToken заданий библиотеки клиенту не отдаётся: сервер находит его по номеру сам.
// template — переключённый «на лету» шаблон; authorize — инжектируется из PlayPage для вошедшего учителя
export type PlaySource =
  | { kind: 'share'; token: string; template?: ActivityKind; authorize?: PlayAuthorize }
  | { kind: 'library'; number: number; template?: ActivityKind; authorize?: PlayAuthorize }

// Путь маршрутов игры без префикса /api; токен экранируется, чтобы не выйти за пределы /play
export function playApiPath(source: PlaySource): string {
  if (source.kind === 'share') return `/play/${encodeURIComponent(source.token)}`
  return `/library/play/${source.number}`
}

export function playQuery(source: PlaySource): string {
  if (source.template === undefined) return ''
  return `?template=${encodeURIComponent(source.template)}`
}

type PlayRequestOptions = {
  method?: 'GET' | 'POST'
  body?: unknown
  timeoutMs?: number
  signal?: AbortSignal
}

export async function playRequest<T>(
  source: PlaySource,
  suffix: string,
  schema: ResponseSchema<T>,
  options: PlayRequestOptions = {},
): Promise<T> {
  const path = `${playApiPath(source)}${suffix}${playQuery(source)}`
  const requestAsGuest = () => apiRequest(path, schema, options)
  if (!source.authorize) return requestAsGuest()

  try {
    return await source.authorize((accessToken) => apiRequest(path, schema, { ...options, accessToken }))
  } catch (error) {
    // Библиотека открыта и гостю: если вход закончился посреди игры, ответы всё равно можно проверить
    if (source.kind !== 'library' || !isApiStatus(error, UNAUTHORIZED_STATUS)) throw error
    try {
      return await requestAsGuest()
    } catch (guestError) {
      // Шаблон закрыт для гостя: задание на месте, нужен вход — поэтому исходная 401, а не «не найдено»
      if (source.template !== undefined && isApiStatus(guestError, NOT_FOUND_STATUS)) throw error
      throw guestError
    }
  }
}

function isApiStatus(error: unknown, status: number): boolean {
  return error instanceof ApiError && error.status === status
}

export function isPlaySourceValid(source: PlaySource | null): source is PlaySource {
  if (source === null) return false
  if (source.kind === 'share') return shareTokenSchema.safeParse(source.token).success
  return libraryNumberSchema.safeParse(source.number).success
}
