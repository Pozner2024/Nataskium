import { describe, expect, it, vi } from 'vitest'
import {
  type ActivityRepository,
  type ImageActivityDeps,
  type StoredActivity,
  activityErrors,
  makeCreateImageActivity,
  makeUpdateImageActivity,
} from '../src/shared/application'

type Input = { group: string; images: string[] }

const TEACHER = 'teacher'
const ID = 'activity'
const INPUT: Input = { group: 'other', images: ['a', 'b'] }
const STORED: StoredActivity<Input> = {
  ...INPUT, id: ID, shareToken: 'token', joinCode: '1234', createdAt: new Date(0), updatedAt: new Date(0),
}

function setup({ storage = true } = {}) {
  const log: string[] = []
  const repository = {
    countByTeacher: vi.fn().mockResolvedValue(0),
    groupExists: vi.fn().mockResolvedValue(true),
    findOwned: vi.fn().mockResolvedValue(STORED),
    create: vi.fn<ActivityRepository<Input>['create']>().mockResolvedValue(STORED),
    updateOwned: vi.fn<ActivityRepository<Input>['updateOwned']>().mockResolvedValue(STORED),
    softDeleteOwned: vi.fn().mockResolvedValue(true),
    findByShareToken: vi.fn().mockResolvedValue(null),
  }
  const images = {
    attach: vi.fn(async (_id: string, _teacher: string, ids: string[]) => ids.length),
    detachMissing: vi.fn().mockResolvedValue(['old']),
  }
  const imageFiles = {
    deleteDetached: vi.fn(async (ids: string[]) => {
      log.push('discard')
      return ids
    }),
    removeFiles: vi.fn().mockResolvedValue(undefined),
  }
  const deps: ImageActivityDeps<Input> = {
    repository,
    transaction: async (work) => {
      try {
        const result = await work({ repository, images })
        log.push('commit')
        return result
      } catch (error) {
        log.push('rollback')
        throw error
      }
    },
    imageFiles: storage ? imageFiles : null,
    errors: activityErrors({ notFound: 'Not found', limitReached: 'Limit' }),
    imageIdsOf: (input) => input.images,
    label: 'Test',
  }
  return { deps, repository, images, imageFiles, log }
}

describe('задание с картинками', () => {
  it('занятый код откатывает транзакцию и пробует следующий, картинки привязываются один раз', async () => {
    const { deps, repository, images, log } = setup()
    repository.create.mockResolvedValueOnce(null)
    await expect(makeCreateImageActivity(deps)(TEACHER, INPUT)).resolves.toBe(STORED)
    expect(log).toEqual(['rollback', 'commit'])
    expect(images.attach).toHaveBeenCalledExactlyOnceWith(ID, TEACHER, INPUT.images)
  })

  it('удалённый учитель — откат и 401', async () => {
    const { deps, repository, log } = setup()
    repository.create.mockResolvedValue('referenceMissing')
    await expect(makeCreateImageActivity(deps)(TEACHER, INPUT)).rejects.toMatchObject({ status: 401 })
    expect(log).toEqual(['rollback'])
  })

  it('чужая картинка откатывает создание и изменение, файлы не удаляются', async () => {
    const { deps, images, imageFiles, log } = setup()
    images.attach.mockResolvedValue(1)
    await expect(makeCreateImageActivity(deps)(TEACHER, INPUT)).rejects.toMatchObject({ status: 400 })
    await expect(makeUpdateImageActivity(deps)(TEACHER, ID, INPUT)).rejects.toMatchObject({ status: 400 })
    expect(log).toEqual(['rollback', 'rollback'])
    expect(imageFiles.deleteDetached).not.toHaveBeenCalled()
  })

  it('файлы убранных картинок удаляются после коммита', async () => {
    const { deps, imageFiles, log } = setup()
    await makeUpdateImageActivity(deps)(TEACHER, ID, INPUT)
    expect(log).toEqual(['commit', 'discard'])
    expect(imageFiles.removeFiles).toHaveBeenCalledWith(['old'])
  })

  it.each([
    { name: 'повтор картинки — 400', storage: true, images: ['a', 'a'], status: 400 },
    { name: 'нет хранилища — 503', storage: false, images: ['a'], status: 503 },
  ])('$name до обращения к базе', async ({ storage, images, status }) => {
    const { deps, repository, log } = setup({ storage })
    const input = { ...INPUT, images }
    await expect(makeCreateImageActivity(deps)(TEACHER, input)).rejects.toMatchObject({ status })
    await expect(makeUpdateImageActivity(deps)(TEACHER, ID, input)).rejects.toMatchObject({ status })
    expect(repository.groupExists).not.toHaveBeenCalled()
    expect(log).toEqual([])
  })
})
