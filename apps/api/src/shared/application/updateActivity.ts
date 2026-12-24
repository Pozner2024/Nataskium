import type { ActivityErrors, ActivityGroupInput, ActivityRepository } from './activityCrud'
import { requireActivityUpdate } from './requireActivityUpdate'

export function makeUpdateActivity<Input extends ActivityGroupInput, Stored>({
  repository,
  errors,
}: {
  repository: ActivityRepository<Input, Stored>
  errors: ActivityErrors
}) {
  return async function updateActivity(teacherId: string, id: string, input: Input, expectedRevision?: Date): Promise<Stored> {
    if (!(await repository.groupExists(input.group))) throw errors.unknownGroup()
    return requireActivityUpdate(
      await repository.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => repository.findOwned(id, teacherId),
      errors.notFound,
    )
  }
}
