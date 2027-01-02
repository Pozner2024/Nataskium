import type { CompatibleTemplatesResponse } from '@nataskium/shared/schemas'
import { getCompatibleTemplates, type CompatibleTemplatesResult, type ParsedActivity } from '@nataskium/shared/template-switch'
import { parseStoredActivityRow, switchCacheKey, templateSeedKey, type RawActivityRow } from '../../../shared/application'
import { quizNotFound } from './quizErrors'

export type OwnedActivityReader = {
  findOwnedAny(id: string, teacherId: string): Promise<RawActivityRow | null>
}

type CachedCompatibleTemplates = (source: ParsedActivity, cacheKey: string, seedKey: string) => CompatibleTemplatesResult

export function makeGetCompatibleTemplates(deps: { activities: OwnedActivityReader; getCompatible?: CachedCompatibleTemplates }) {
  return async function getActivityCompatibleTemplates(
    teacherId: string,
    id: string,
  ): Promise<CompatibleTemplatesResponse> {
    const row = await deps.activities.findOwnedAny(id, teacherId)
    if (row === null) throw quizNotFound()

    const parsed = parseStoredActivityRow(row)
    const seedKey = templateSeedKey(row)
    return deps.getCompatible ? deps.getCompatible(parsed, switchCacheKey(row), seedKey) : getCompatibleTemplates(parsed, seedKey)
  }
}
