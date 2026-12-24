import type { ActivityErrors, ActivityGroupInput, ActivityRepository, StoredActivity } from './activityCrud'
import {
  type ActivityImageFiles,
  type ActivityImageLinks,
  discardActivityImages,
  requireUsableImages,
  syncActivityImages,
} from './activityImages'
import { type ActivityCodeGenerators, type CreateActivityOptions, makeCreateActivity } from './createActivity'
import { requireActivityUpdate } from './requireActivityUpdate'

export type ActivityTransaction<Repositories> = <T>(
  work: (deps: Repositories & { images: ActivityImageLinks }) => Promise<T>,
) => Promise<T>

export type ImageActivityDeps<Input> = {
  repository: ActivityRepository<Input>
  transaction: ActivityTransaction<{ repository: ActivityRepository<Input> }>
  // null — хранилище не настроено
  imageFiles: ActivityImageFiles | null
  errors: ActivityErrors
  imageIdsOf: (input: Input) => string[]
  label: string
}

// Исключение, а не возврат: иначе транзакция не откатится
class NotCreated extends Error {
  constructor(readonly reason: null | 'referenceMissing') {
    super()
  }
}

export function makeCreateImageActivity<Input extends ActivityGroupInput>({
  repository,
  transaction,
  imageFiles,
  errors,
  imageIdsOf,
  ...generators
}: ImageActivityDeps<Input> & ActivityCodeGenerators) {
  const createWithImages: ActivityRepository<Input>['create'] = async (teacherId, input, ...rest) => {
    try {
      return await transaction(async (tx) => {
        const created = await tx.repository.create(teacherId, input, ...rest)
        if (created === null || created === 'referenceMissing') throw new NotCreated(created)
        await syncActivityImages(tx.images, created.id, teacherId, imageIdsOf(input))
        return created
      })
    } catch (error) {
      if (error instanceof NotCreated) return error.reason
      throw error
    }
  }
  const createActivity = makeCreateActivity({ repository: { ...repository, create: createWithImages }, errors, ...generators })

  return async function createImageActivity(
    teacherId: string,
    input: Input,
    options?: CreateActivityOptions,
  ): Promise<StoredActivity<Input>> {
    requireUsableImages(imageIdsOf(input), imageFiles)
    return createActivity(teacherId, input, options)
  }
}

export function makeUpdateImageActivity<Input extends ActivityGroupInput>({
  repository,
  transaction,
  imageFiles,
  errors,
  imageIdsOf,
  label,
}: ImageActivityDeps<Input>) {
  return async function updateImageActivity(
    teacherId: string,
    id: string,
    input: Input,
    expectedRevision?: Date,
  ): Promise<StoredActivity<Input>> {
    const imageIds = imageIdsOf(input)
    requireUsableImages(imageIds, imageFiles)
    if (!(await repository.groupExists(input.group))) throw errors.unknownGroup()
    const { updated, detached } = await transaction(async (tx) => {
      const updated = await requireActivityUpdate(
        await tx.repository.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => tx.repository.findOwned(id, teacherId),
        errors.notFound,
      )
      return { updated, detached: await syncActivityImages(tx.images, id, teacherId, imageIds) }
    })
    await discardActivityImages(imageFiles, detached, label)
    return updated
  }
}
