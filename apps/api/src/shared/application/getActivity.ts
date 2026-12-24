import type { ActivityErrors } from './activityCrud'

export function makeGetActivity<Stored>(deps: {
  repository: { findOwned(id: string, teacherId: string): Promise<Stored | null> }
  errors: ActivityErrors
}) {
  return async function getActivity(teacherId: string, id: string): Promise<Stored> {
    const activity = await deps.repository.findOwned(id, teacherId)
    if (activity === null) throw deps.errors.notFound()
    return activity
  }
}
