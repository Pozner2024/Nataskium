import type { PuzzleRepository } from '../types'
import { puzzleNotFound } from './puzzleErrors'

export function makeDeletePuzzle(puzzle: Pick<PuzzleRepository, 'softDeleteOwned'>) {
  return async function deletePuzzle(teacherId: string, id: string): Promise<void> {
    if (!(await puzzle.softDeleteOwned(id, teacherId))) throw puzzleNotFound()
  }
}
