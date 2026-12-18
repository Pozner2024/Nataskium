import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { MatchingInput } from '@nataskium/shared/schemas'
import type { MatchingRepository, StoredMatching } from '../types'
import { matchingNotFound, unknownGroup } from './matchingErrors'

export function makeUpdateMatching(deps: { matchings: MatchingRepository }) {
  return async function updateMatching(teacherId: string, id: string, input: MatchingInput, expectedRevision?: Date): Promise<StoredMatching> {
    if (!(await deps.matchings.groupExists(input.group))) throw unknownGroup()
    return requireActivityUpdate(
      await deps.matchings.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.matchings.findOwned(id, teacherId),
      matchingNotFound,
    )
  }
}
