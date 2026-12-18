import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { ComboInput } from '@nataskium/shared/schemas'
import type { ComboWriteDeps, StoredCombo } from '../types'
import { comboNotFound, unknownGroup } from './comboErrors'
import { collectComboImageIds, discardImages, syncComboImages } from './comboImages'

export function makeUpdateCombo(deps: ComboWriteDeps) {
  return async function updateCombo(teacherId: string, id: string, input: ComboInput, expectedRevision?: Date): Promise<StoredCombo> {
    const imageIds = collectComboImageIds(input, deps.imageFiles)
    if (!(await deps.combo.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ combo, images }) => {
      const updated = await requireActivityUpdate(
        await combo.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => combo.findOwned(id, teacherId),
        comboNotFound,
      )
      return { updated, detached: await syncComboImages(images, id, teacherId, imageIds) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
