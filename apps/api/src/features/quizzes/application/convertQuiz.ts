import {
  MAX_QUIZZES_PER_TEACHER,
  type ConvertActivityInput,
  type ConvertActivityResponse,
} from '@nataskium/shared/schemas'
import { convertActivity } from '@nataskium/shared/template-switch'
import {
  createConvertedActivityCopy,
  parseStoredActivityRow,
  type CreateConvertedCopyDeps,
  type RawActivityRow,
} from '../../../shared/application'
import { AppError } from '../../../shared/errors'
import { quizLimitReached, quizNotFound } from './quizErrors'

const BAD_REQUEST_STATUS = 400

export type ConvertQuizDeps = CreateConvertedCopyDeps & {
  activities: {
    findOwnedAny(id: string, teacherId: string): Promise<RawActivityRow | null>
    countByTeacher(teacherId: string): Promise<number>
    setFolderOwned(id: string, teacherId: string, folderId: string | null): Promise<boolean>
  }
}

export function makeConvertQuiz(deps: ConvertQuizDeps) {
  return async function convertQuiz(
    teacherId: string,
    id: string,
    input: ConvertActivityInput,
  ): Promise<ConvertActivityResponse> {
    const row = await deps.activities.findOwnedAny(id, teacherId)
    if (row === null) throw quizNotFound()

    const parsed = parseStoredActivityRow(row)
    if (input.targetType === parsed.type) {
      throw new AppError(BAD_REQUEST_STATUS, 'Target template must differ from source template')
    }

    const seedKey = `${row.id}:${row.updatedAt.toISOString()}`
    const converted = convertActivity(parsed, input.targetType, seedKey)
    if (converted === null) {
      throw new AppError(BAD_REQUEST_STATUS, 'Cannot convert activity to this template')
    }

    if ((await deps.activities.countByTeacher(teacherId)) >= MAX_QUIZZES_PER_TEACHER) {
      throw quizLimitReached()
    }

    const created = await createConvertedActivityCopy(deps, teacherId, converted)

    // Сохраняем папку исходника у новой скрытой копии
    if (row.folderId !== undefined && row.folderId !== null) {
      await deps.activities.setFolderOwned(created.quizId, teacherId, row.folderId)
    }

    return created
  }
}
