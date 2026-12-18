import type { CompatibleTemplatesResponse } from '@nataskium/shared/schemas'
import { getCompatibleTemplates } from '@nataskium/shared/template-switch'
import { parseStoredActivityRow, type RawActivityRow } from '../../../shared/application'
import { quizNotFound } from './quizErrors'

export type OwnedActivityReader = {
  findOwnedAny(id: string, teacherId: string): Promise<RawActivityRow | null>
}

export function makeGetCompatibleTemplates(deps: { activities: OwnedActivityReader; getCompatible?: typeof getCompatibleTemplates }) {
  return async function getActivityCompatibleTemplates(
    teacherId: string,
    id: string,
  ): Promise<CompatibleTemplatesResponse> {
    const row = await deps.activities.findOwnedAny(id, teacherId)
    if (row === null) throw quizNotFound()

    const parsed = parseStoredActivityRow(row)
    const seedKey = `${row.id}:${row.updatedAt.toISOString()}`
    return deps.getCompatible ? deps.getCompatible(parsed, seedKey) : getCompatibleTemplates(parsed, seedKey)
  }
}
