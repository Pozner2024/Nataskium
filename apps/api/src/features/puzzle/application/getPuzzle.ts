import type { PuzzleRepository, StoredPuzzle } from '../types'
import { puzzleNotFound } from './puzzleErrors'

export function makeGetPuzzle(puzzle: Pick<PuzzleRepository, 'findOwned'>) {
  return async function getPuzzle(teacherId: string, id: string): Promise<StoredPuzzle> {
    const found = await puzzle.findOwned(id, teacherId)
    if (found === null) throw puzzleNotFound()
    return found
  }
}
