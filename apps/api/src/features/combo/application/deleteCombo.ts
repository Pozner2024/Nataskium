import type { ComboWriteDeps } from '../types'
import { comboNotFound } from './comboErrors'
import { discardImages } from './comboImages'

export function makeDeleteCombo(deps: Omit<ComboWriteDeps, 'combo'>) {
  return async function deleteCombo(teacherId: string, id: string): Promise<void> {
    const detached = await deps.transaction(async ({ combo, images }) => {
      if (!(await combo.softDeleteOwned(id, teacherId))) throw comboNotFound()
      return images.detachMissing(id, teacherId, [])
    })
    await discardImages(deps.imageFiles, detached)
  }
}
