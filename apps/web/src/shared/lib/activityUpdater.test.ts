import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR_STATUS } from '../api'
import { createActivityUpdater } from './activityUpdater'
import { editorSnapshot } from './editorSnapshot'

type Draft = { title: string; hiddenFromLibrary?: boolean }
type Saved = Draft & { updatedAt: string }

const LOST = new ApiError(NETWORK_ERROR_STATUS)
const CONFLICT = new ApiError(412)

const api = {
  get: vi.fn<(id: string, accessToken: string) => Promise<Saved>>(),
  update: vi.fn<(id: string, input: Draft, accessToken: string, updatedAt?: string) => Promise<Saved>>(),
}

function createUpdater() {
  return createActivityUpdater<Draft, Saved>({
    api,
    request: (send) => send('token'),
    readSaved: ({ updatedAt, ...draft }) => ({ revision: updatedAt, snapshot: editorSnapshot(draft) }),
  })
}

beforeEach(() => {
  api.get.mockReset()
  api.update.mockReset()
})

describe('createActivityUpdater', () => {
  it('повторяет сохранение один раз с прочитанной ревизией', async () => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(LOST).mockRejectedValueOnce(CONFLICT).mockResolvedValueOnce({ title: 'B', updatedAt: 'r3' })
    api.get.mockResolvedValue({ title: 'A', updatedAt: 'r2' })
    await expect(updater.update('q1', { title: 'A' }, 'r1')).rejects.toBe(LOST)

    await expect(updater.update('q1', { title: 'B' }, 'r1')).resolves.toEqual({ title: 'B', updatedAt: 'r3' })

    expect(api.update).toHaveBeenLastCalledWith('q1', { title: 'B' }, 'token', 'r2')
  })

  it('второй 412 подряд — конфликт без новых повторов', async () => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(LOST).mockRejectedValue(CONFLICT)
    api.get.mockResolvedValue({ title: 'A', updatedAt: 'r2' })
    await expect(updater.update('q1', { title: 'A' }, 'r1')).rejects.toBe(LOST)

    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)

    expect(api.update).toHaveBeenCalledTimes(3)
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('потерялся и ответ на повтор — следующая попытка снова узнаёт своё сохранение', async () => {
    const updater = createUpdater()
    api.update
      .mockRejectedValueOnce(LOST)
      .mockRejectedValueOnce(CONFLICT)
      .mockRejectedValueOnce(LOST)
      .mockRejectedValueOnce(CONFLICT)
      .mockResolvedValueOnce({ title: 'C', updatedAt: 'r4' })
    api.get.mockResolvedValueOnce({ title: 'A', updatedAt: 'r2' }).mockResolvedValueOnce({ title: 'B', updatedAt: 'r3' })
    await expect(updater.update('q1', { title: 'A' }, 'r1')).rejects.toBe(LOST)
    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(LOST)

    await expect(updater.update('q1', { title: 'C' }, 'r1')).resolves.toMatchObject({ title: 'C' })
    expect(api.update).toHaveBeenLastCalledWith('q1', { title: 'C' }, 'token', 'r3')
  })

  it('после успешного сохранения 412 — конфликт без чтения задания', async () => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(LOST).mockResolvedValueOnce({ title: 'A', updatedAt: 'r1' }).mockRejectedValueOnce(CONFLICT)
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)
    await updater.update('q1', { title: 'A' }, 'r1')

    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)
    expect(api.get).not.toHaveBeenCalled()
  })

  it.each([400, 401, 429, 500])('ответ %i между попытками не стирает память о потерянном сохранении', async (status) => {
    const updater = createUpdater()
    api.update
      .mockRejectedValueOnce(LOST)
      .mockRejectedValueOnce(new ApiError(status))
      .mockRejectedValueOnce(CONFLICT)
      .mockResolvedValueOnce({ title: 'C', updatedAt: 'r3' })
    api.get.mockResolvedValue({ title: 'A', updatedAt: 'r2' })
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)
    await updater.update('q1', { title: 'B' }, 'r1').catch(() => undefined)

    await expect(updater.update('q1', { title: 'C' }, 'r1')).resolves.toMatchObject({ title: 'C' })
    expect(api.update).toHaveBeenLastCalledWith('q1', { title: 'C' }, 'token', 'r2')
  })

  it.each([500, 502, 504])('ответ %i мог прийти уже после записи — такое сохранение тоже запоминается', async (status) => {
    const updater = createUpdater()
    api.update
      .mockRejectedValueOnce(new ApiError(status))
      .mockRejectedValueOnce(CONFLICT)
      .mockResolvedValueOnce({ title: 'B', updatedAt: 'r3' })
    api.get.mockResolvedValue({ title: 'A', updatedAt: 'r2' })
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)

    await expect(updater.update('q1', { title: 'B' }, 'r1')).resolves.toMatchObject({ title: 'B' })
  })

  it.each([400, 429])('ответ %i означает, что записи не было: сам по себе не запоминается', async (status) => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(new ApiError(status)).mockRejectedValueOnce(CONFLICT)
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)

    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)
    expect(api.get).not.toHaveBeenCalled()
  })

  it('задание на сервере чужое — потерянное сохранение забыто, повтора нет', async () => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(LOST).mockRejectedValue(CONFLICT)
    api.get.mockResolvedValue({ title: 'Чужое', updatedAt: 'r2' })
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)

    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)
    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)
    expect(api.get).toHaveBeenCalledTimes(1)
    expect(api.update).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['другое задание', 'q2', 'r1', CONFLICT],
    ['заново загруженная ревизия', 'q1', 'r5', CONFLICT],
    ['428', 'q1', 'r1', new ApiError(428)],
  ])('%s — ошибка без чтения задания', async (_name, id, revision, error) => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(LOST).mockRejectedValueOnce(error)
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)

    await expect(updater.update(id, { title: 'B' }, revision)).rejects.toBe(error)
    expect(api.get).not.toHaveBeenCalled()
  })

  it('учитель ушёл, пока задание перечитывалось, — на сервер ничего не пишется', async () => {
    const updater = createUpdater()
    api.update.mockRejectedValueOnce(LOST).mockRejectedValueOnce(CONFLICT)
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)
    api.get.mockImplementation(async () => {
      updater.forget()
      return { title: 'A', updatedAt: 'r2' }
    })

    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)
    expect(api.update).toHaveBeenCalledTimes(2)
  })

  it('сохранение, потерянное уже после ухода, не запоминается', async () => {
    const updater = createUpdater()
    api.update.mockImplementationOnce(async () => {
      updater.forget()
      throw LOST
    })
    await updater.update('q1', { title: 'A' }, 'r1').catch(() => undefined)
    api.update.mockRejectedValueOnce(CONFLICT)

    await expect(updater.update('q1', { title: 'B' }, 'r1')).rejects.toBe(CONFLICT)
    expect(api.get).not.toHaveBeenCalled()
  })
})
