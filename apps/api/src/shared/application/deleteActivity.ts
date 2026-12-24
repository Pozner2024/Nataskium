import type { ActivityErrors } from './activityCrud'

// Мягкое удаление; физически строку удаляет общий purge через 30 дней
export function makeDeleteActivity(deps: {
  repository: { softDeleteOwned(id: string, teacherId: string): Promise<boolean> }
  errors: ActivityErrors
}) {
  return async function deleteActivity(teacherId: string, id: string): Promise<void> {
    if (!(await deps.repository.softDeleteOwned(id, teacherId))) throw deps.errors.notFound()
  }
}
