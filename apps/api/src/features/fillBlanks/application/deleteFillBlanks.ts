import type { FillBlanksRepository } from '../types'
import { fillBlanksNotFound } from './fillBlanksErrors'

// Мягкое удаление; физически строку удаляет общий purge через 30 дней
export function makeDeleteFillBlanks(deps: { fillBlanks: FillBlanksRepository }) {
  return async function deleteFillBlanks(teacherId: string, id: string): Promise<void> {
    if (!(await deps.fillBlanks.softDeleteOwned(id, teacherId))) throw fillBlanksNotFound()
  }
}
