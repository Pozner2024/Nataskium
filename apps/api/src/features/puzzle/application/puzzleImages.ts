import type { PuzzleImageFiles, PuzzleImageLinks } from '../types'
import { unknownImage } from './puzzleErrors'

export async function syncPuzzleImage(
  images: PuzzleImageLinks,
  quizId: string,
  teacherId: string,
  imageId: string,
): Promise<string[]> {
  const ids = [imageId]
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw unknownImage()
  return images.detachMissing(quizId, teacherId, ids)
}

export async function discardImages(files: PuzzleImageFiles, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error('Puzzle image cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}
