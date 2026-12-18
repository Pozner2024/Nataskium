import type { ComboWriteDeps } from '../types'
import { comboNotFound } from './comboErrors'

export function makeDeleteCombo(deps: Omit<ComboWriteDeps, 'combo'>) {
  return async function deleteCombo(teacherId: string, id: string): Promise<void> {
    await deps.transaction(async ({ combo }) => {
      if (!(await combo.softDeleteOwned(id, teacherId))) throw comboNotFound()
    })
  }
}
