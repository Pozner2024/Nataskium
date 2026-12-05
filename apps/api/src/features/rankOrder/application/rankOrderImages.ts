import type { RankOrderInput } from '@nataskium/shared/schemas'
import type { RankOrderImageFiles, RankOrderImageLinks } from '../types'
import { duplicateImage, imageStorageUnavailable, unknownImage } from './rankOrderErrors'

export function collectImageIds(input: RankOrderInput, files: RankOrderImageFiles | null): string[] {
  const ids = input.items.map((item) => item.imageId).filter((id): id is string => id !== null)
  if (ids.length > 0 && files === null) throw imageStorageUnavailable()
  if (new Set(ids).size !== ids.length) throw duplicateImage()
  return ids
}

export async function syncRankOrderImages(
  images: RankOrderImageLinks,
  quizId: string,
  teacherId: string,
  ids: string[],
): Promise<string[]> {
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw unknownImage()
  return images.detachMissing(quizId, teacherId, ids)
}

export async function discardImages(files: RankOrderImageFiles | null, ids: string[]): Promise<void> {
  if (files === null || ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error('Rank order image cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}
