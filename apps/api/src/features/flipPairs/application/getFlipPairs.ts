import type { FlipPairsRepository, StoredFlipPairs } from '../types'
import { flipPairsNotFound } from './flipPairsErrors'

export function makeGetFlipPairs(flipPairs: Pick<FlipPairsRepository, 'findOwned'>) {
  return async function getFlipPairs(teacherId: string, id: string): Promise<StoredFlipPairs> {
    const found = await flipPairs.findOwned(id, teacherId)
    if (found === null) throw flipPairsNotFound()
    return found
  }
}
