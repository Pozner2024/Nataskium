import { ApiError, NETWORK_ERROR_STATUS, PRECONDITION_FAILED_STATUS } from '../api'
import { editorSnapshot } from './editorSnapshot'

const SERVER_ERROR_STATUS = 500

type ActivityUpdaterOptions<Input, Saved> = {
  api: {
    get(id: string, accessToken: string): Promise<Saved>
    update(id: string, input: Input, accessToken: string, updatedAt?: string): Promise<Saved>
  }
  request: (send: (accessToken: string) => Promise<Saved>) => Promise<Saved>
  // snapshot — editorSnapshot всего содержимого после той же схемы, что и при отправке
  readSaved: (response: Saved) => { revision: string | undefined; snapshot: string }
}

type LostSaves = { id: string; revision: string | undefined; snapshots: readonly string[] }

function hasStatus(error: unknown, status: number): boolean {
  return error instanceof ApiError && error.status === status
}

// Нет ответа или 5xx: прокси отвечает 502 и 504 и тогда, когда сервер успел записать
function mayHaveBeenSaved(error: unknown): boolean {
  return error instanceof ApiError && (error.status === NETWORK_ERROR_STATUS || error.status >= SERVER_ERROR_STATUS)
}

// Сервер мог сохранить задание, а ответ — потеряться: ревизия в редакторе устарела, и каждый повтор получал бы 412.
// Тогда сверяем задание на сервере с тем, что отправляли сами, и повторяем с его ревизией. Не совпало — конфликт
export function createActivityUpdater<Input extends { hiddenFromLibrary?: boolean }, Saved>(
  { api, request, readSaved }: ActivityUpdaterOptions<Input, Saved>,
) {
  let lost: LostSaves | null = null
  let session = 0

  function forget(): void {
    lost = null
    session += 1
  }

  async function readCurrent(id: string) {
    return readSaved(await request((accessToken) => api.get(id, accessToken)))
  }

  async function update(id: string, input: Input, revision: string | undefined): Promise<Saved> {
    const startedSession = session
    // Без связи нажимают несколько раз: сохраниться могла любая из этих попыток
    const lostSnapshots = lost?.id === id && lost.revision === revision ? lost.snapshots : []
    const snapshot = editorSnapshot(input)

    async function send(expectedRevision: string | undefined): Promise<Saved> {
      try {
        const response = await request((accessToken) => api.update(id, input, accessToken, expectedRevision))
        if (session === startedSession) lost = null
        return response
      } catch (error) {
        if (session === startedSession && mayHaveBeenSaved(error)) {
          lost = { id, revision, snapshots: [...lostSnapshots, snapshot] }
        }
        throw error
      }
    }

    try {
      return await send(revision)
    } catch (error) {
      if (!hasStatus(error, PRECONDITION_FAILED_STATUS) || lostSnapshots.length === 0) throw error
      if (session !== startedSession) throw error

      // Сверить не удалось — показываем конфликт, но попытку помним: следующая сверит снова
      const saved = await readCurrent(id).catch(() => null)
      if (saved === null || session !== startedSession) throw error
      if (saved.revision === undefined || !lostSnapshots.includes(saved.snapshot)) {
        lost = null
        throw error
      }
      return send(saved.revision)
    }
  }

  return { update, forget }
}
