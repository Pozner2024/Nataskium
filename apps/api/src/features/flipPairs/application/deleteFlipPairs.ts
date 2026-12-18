import type { FlipPairsWriteDeps } from '../types'
import { flipPairsNotFound } from './flipPairsErrors'

export function makeDeleteFlipPairs(deps: Omit<FlipPairsWriteDeps, 'flipPairs'>) {
  return async function deleteFlipPairs(teacherId: string, id: string): Promise<void> {
    await deps.transaction(async ({ flipPairs }) => {
      if (!(await flipPairs.softDeleteOwned(id, teacherId))) throw flipPairsNotFound()
    })
  }
}
