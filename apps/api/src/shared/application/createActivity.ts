import { MAX_ACTIVITIES_PER_TEACHER } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../utils'
import type { ActivityErrors, ActivityGroupInput, ActivityRepository } from './activityCrud'

export type ActivityCodeGenerators = {
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateActivityDeps<Input, Stored> = ActivityCodeGenerators & {
  repository: ActivityRepository<Input, Stored>
  errors: ActivityErrors
}

// По умолчанию задание публикуется в библиотеку (ADR-0002); копия из библиотеки — непубличная (ADR-0005)
export type CreateActivityOptions = { isPublic?: boolean; folderId?: string }

export function makeCreateActivity<Input extends ActivityGroupInput, Stored>({
  repository,
  errors,
  generateShareToken = randomShareToken,
  generateJoinCode = randomJoinCode,
}: CreateActivityDeps<Input, Stored>) {
  // Внешних ключей два: группа и учитель. Группа на месте — значит, аккаунт удалён при ещё действующем access-токене:
  // тот же 401, что и у requireAuth
  async function referenceMissingError(input: Input): Promise<AppError> {
    if (!(await repository.groupExists(input.group))) return errors.unknownGroup()
    return new UnauthorizedError()
  }

  return async function createActivity(teacherId: string, input: Input, options: CreateActivityOptions = {}): Promise<Stored> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    if (!(await repository.groupExists(input.group))) throw errors.unknownGroup()
    // Гонку двух параллельных созданий на последнем задании не закрываем: лимит мягкий, как у викторин
    if ((await repository.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw errors.limitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await repository.create(
        teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, options.folderId,
      )
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
