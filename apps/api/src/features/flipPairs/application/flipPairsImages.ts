import type { FlipPairsInput } from '@nataskium/shared/schemas'
import type { FlipPairsImageFiles, FlipPairsImageLinks } from '../types'
import { duplicateImage, imageStorageUnavailable, unknownImage } from './flipPairsErrors'

export function collectImageIds(input: FlipPairsInput, files: FlipPairsImageFiles | null): string[] {
  const ids = input.cards.map((card) => card.imageId).filter((id): id is string => id !== null)
  if (ids.length > 0 && files === null) throw imageStorageUnavailable()
  if (new Set(ids).size !== ids.length) throw duplicateImage()
  return ids
}

export async function syncFlipPairsImages(
  images: FlipPairsImageLinks,
  quizId: string,
  teacherId: string,
  ids: string[],
): Promise<string[]> {
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw unknownImage()
  return images.detachMissing(quizId, teacherId, ids)
}

export async function discardImages(files: FlipPairsImageFiles | null, ids: string[]): Promise<void> {
  if (files === null || ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error('Flip pairs image cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}
