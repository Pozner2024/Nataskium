import type { ActivityErrors } from './activityCrud'

export function makeDeleteActivity(deps: {
  repository: { softDeleteOwned(id: string, teacherId: string): Promise<boolean> }
  errors: ActivityErrors
}) {
  return async function deleteActivity(teacherId: string, id: string): Promise<void> {
    if (!(await deps.repository.softDeleteOwned(id, teacherId))) throw deps.errors.notFound()
  }
}
