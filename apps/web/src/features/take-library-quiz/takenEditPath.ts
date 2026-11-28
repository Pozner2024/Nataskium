import { editActivityPath } from '@nataskium/shared/routes'
import type { TakenActivity } from './types'

// Адрес редактора копии без языкового префикса: у каждого типа задания свой редактор
export function takenEditPath(taken: TakenActivity): string {
  return editActivityPath(taken.type, taken.quizId)
}
