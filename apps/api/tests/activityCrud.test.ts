import { MAX_ACTIVITIES_PER_TEACHER } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import {
  type ActivityRepository,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../src/shared/application'
import { JOIN_CODE_LENGTH_SCHEDULE } from '../src/shared/utils'

type Input = { group: string; hiddenFromLibrary?: boolean }
type Stored = { id: string }

const TEACHER = 'teacher'
const ID = 'activity'
const INPUT: Input = { group: 'other' }
const STORED: Stored = { id: ID }
const REVISION = new Date('2026-12-24T08:00:00.000Z')
const errors = activityErrors({ notFound: 'Sample not found', limitReached: 'Sample limit reached' })

function makeRepository(overrides: Partial<ActivityRepository<Input, Stored>> = {}): ActivityRepository<Input, Stored> {
  return {
    countByTeacher: vi.fn().mockResolvedValue(0),
    groupExists: vi.fn().mockResolvedValue(true),
    findOwned: vi.fn().mockResolvedValue(STORED),
    create: vi.fn().mockResolvedValue(STORED),
    updateOwned: vi.fn().mockResolvedValue(STORED),
    softDeleteOwned: vi.fn().mockResolvedValue(true),
    findByShareToken: vi.fn().mockResolvedValue(STORED),
    ...overrides,
  }
}

describe('makeCreateActivity', () => {
  it('раздел проверяется раньше лимита, лимит — раньше записи', async () => {
    const full = { countByTeacher: vi.fn().mockResolvedValue(MAX_ACTIVITIES_PER_TEACHER) }
    const both = makeRepository({ ...full, groupExists: vi.fn().mockResolvedValue(false) })
    await expect(makeCreateActivity({ repository: both, errors })(TEACHER, INPUT)).rejects.toMatchObject({ status: 400, message: 'Unknown group' })
    const limited = makeRepository(full)
    await expect(makeCreateActivity({ repository: limited, errors })(TEACHER, INPUT)).rejects.toMatchObject({ status: 409, message: 'Sample limit reached' })
    expect(both.create).not.toHaveBeenCalled()
    expect(limited.create).not.toHaveBeenCalled()
  })

  it('занятый код или токен — новая попытка с новой парой', async () => {
    const repository = makeRepository({ create: vi.fn().mockResolvedValueOnce(null).mockResolvedValue(STORED) })
    let attempt = 0
    const generateJoinCode = vi.fn((length: number) => `${length}-${attempt}`)
    const create = makeCreateActivity({ repository, errors, generateShareToken: () => `token-${++attempt}`, generateJoinCode })

    await expect(create(TEACHER, INPUT)).resolves.toBe(STORED)

    expect(repository.create).toHaveBeenNthCalledWith(1, TEACHER, INPUT, 'token-1', expect.any(String), true, undefined)
    expect(repository.create).toHaveBeenNthCalledWith(2, TEACHER, INPUT, 'token-2', expect.any(String), true, undefined)
    expect(generateJoinCode.mock.calls.map(([length]) => length)).toEqual(JOIN_CODE_LENGTH_SCHEDULE.slice(0, 2))
  })

  it('все попытки заняты — внутренняя ошибка', async () => {
    const repository = makeRepository({ create: vi.fn().mockResolvedValue(null) })
    await expect(makeCreateActivity({ repository, errors })(TEACHER, INPUT)).rejects.toThrow('Could not generate a unique share token or join code')
    expect(repository.create).toHaveBeenCalledTimes(JOIN_CODE_LENGTH_SCHEDULE.length)
  })

  it('во время записи исчез аккаунт — 401, исчез раздел — 400', async () => {
    const create = vi.fn().mockResolvedValue('referenceMissing')
    await expect(makeCreateActivity({ repository: makeRepository({ create }), errors })(TEACHER, INPUT)).rejects.toMatchObject({ status: 401 })
    const groupExists = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false)
    await expect(makeCreateActivity({ repository: makeRepository({ create, groupExists }), errors })(TEACHER, INPUT)).rejects.toMatchObject({ status: 400 })
  })

  it.each([
    [INPUT, undefined, true, undefined],
    [{ ...INPUT, hiddenFromLibrary: true }, undefined, false, undefined],
    [INPUT, { isPublic: false, folderId: 'folder' }, false, 'folder'],
    [{ ...INPUT, hiddenFromLibrary: true }, { isPublic: true }, true, undefined],
  ])('видимость и папка: %o, %o', async (input, options, isPublic, folderId) => {
    const repository = makeRepository()
    await makeCreateActivity({ repository, errors })(TEACHER, input, options)
    expect(repository.create).toHaveBeenCalledWith(TEACHER, input, expect.any(String), expect.any(String), isPublic, folderId)
  })
})

describe('чтение, изменение и удаление', () => {
  it('читает и удаляет своё, чужое — 404', async () => {
    const own = makeRepository()
    await expect(makeGetActivity({ repository: own, errors })(TEACHER, ID)).resolves.toBe(STORED)
    expect(own.findOwned).toHaveBeenCalledWith(ID, TEACHER)
    await makeDeleteActivity({ repository: own, errors })(TEACHER, ID)
    expect(own.softDeleteOwned).toHaveBeenCalledWith(ID, TEACHER)

    const foreign = makeRepository({ findOwned: vi.fn().mockResolvedValue(null), softDeleteOwned: vi.fn().mockResolvedValue(false) })
    const notFound = { status: 404, message: 'Sample not found' }
    await expect(makeGetActivity({ repository: foreign, errors })(TEACHER, ID)).rejects.toMatchObject(notFound)
    await expect(makeDeleteActivity({ repository: foreign, errors })(TEACHER, ID)).rejects.toMatchObject(notFound)
  })

  it('изменение: успех, неизвестный раздел, устаревшая ревизия, нет задания', async () => {
    const own = makeRepository()
    await expect(makeUpdateActivity({ repository: own, errors })(TEACHER, ID, INPUT, REVISION)).resolves.toBe(STORED)
    expect(own.updateOwned).toHaveBeenCalledWith(ID, TEACHER, INPUT, REVISION)

    const noGroup = makeRepository({ groupExists: vi.fn().mockResolvedValue(false) })
    await expect(makeUpdateActivity({ repository: noGroup, errors })(TEACHER, ID, INPUT)).rejects.toMatchObject({ status: 400 })
    expect(noGroup.updateOwned).not.toHaveBeenCalled()

    const updateOwned = vi.fn().mockResolvedValue(null)
    await expect(makeUpdateActivity({ repository: makeRepository({ updateOwned }), errors })(TEACHER, ID, INPUT, REVISION)).rejects.toMatchObject({ status: 412 })
    const missing = makeRepository({ updateOwned, findOwned: vi.fn().mockResolvedValue(null) })
    await expect(makeUpdateActivity({ repository: missing, errors })(TEACHER, ID, INPUT, REVISION)).rejects.toMatchObject({ status: 404 })
  })
})
