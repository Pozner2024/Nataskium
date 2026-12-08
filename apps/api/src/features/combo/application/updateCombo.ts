import type { ComboInput } from '@nataskium/shared/schemas'
import type { ComboWriteDeps, StoredCombo } from '../types'
import { comboNotFound, unknownGroup } from './comboErrors'
import { collectComboImageIds, discardImages, syncComboImages } from './comboImages'

export function makeUpdateCombo(deps: ComboWriteDeps) {
  return async function updateCombo(teacherId: string, id: string, input: ComboInput): Promise<StoredCombo> {
    const imageIds = collectComboImageIds(input, deps.imageFiles)
    if (!(await deps.combo.groupExists(input.group))) throw unknownGroup()
    const detached = await deps.transaction(async ({ combo, images }) => {
      if (!(await combo.updateOwned(id, teacherId, input))) throw comboNotFound()
      return syncComboImages(images, id, teacherId, imageIds)
    })
    await discardImages(deps.imageFiles, detached)

    const updated = await deps.combo.findOwned(id, teacherId)
    if (updated === null) throw comboNotFound()
    return updated
  }
}
