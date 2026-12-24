import type { QuizInput } from '@nataskium/shared/schemas'
import { AppError } from '../errors'

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

// Настройки, общие для типов заданий: своё содержимое тип добавляет сам
export type ActivitySettings = Omit<QuizInput, 'questions' | 'shuffleQuestions'>

export type UngradedActivitySettings = Omit<ActivitySettings, 'customGradingScale'>

export type StoredActivity<Input> = Input & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type ActivityGroupInput = { group: string; hiddenFromLibrary?: boolean }

// Методы с teacherId сами проверяют владельца, тип и deletedAt: чужое, удалённое и другого типа — как несуществующее.
// findByShareToken — без владельца: для игры по ссылке
export type ActivityRepository<Input, Stored = StoredActivity<Input>> = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<Stored | null>
  // null — занят токен или код; referenceMissing — нет раздела или учителя
  create(
    teacherId: string,
    input: Input,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<Stored | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: Input, expectedRevision?: Date): Promise<Stored | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<Stored | null>
}

export type ActivityErrors = {
  notFound: () => AppError
  limitReached: () => AppError
  unknownGroup: () => AppError
}

export function activityErrors(texts: { notFound: string; limitReached: string }): ActivityErrors {
  return {
    notFound: () => new AppError(NOT_FOUND_STATUS, texts.notFound),
    limitReached: () => new AppError(CONFLICT_STATUS, texts.limitReached),
    unknownGroup: () => new AppError(BAD_REQUEST_STATUS, 'Unknown group'),
  }
}
