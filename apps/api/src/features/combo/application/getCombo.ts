import type { ComboRepository, StoredCombo } from '../types'
import { comboNotFound } from './comboErrors'

export function makeGetCombo(deps: { combo: ComboRepository }) {
  return async function getCombo(teacherId: string, id: string): Promise<StoredCombo> {
    const activity = await deps.combo.findOwned(id, teacherId)
    if (activity === null) throw comboNotFound()
    return activity
  }
}
