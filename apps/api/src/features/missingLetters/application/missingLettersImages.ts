import type { MissingLettersInput } from '@nataskium/shared/schemas'
import type { MissingLettersImageFiles, MissingLettersImageLinks } from '../types'
import { duplicateImage, imageStorageUnavailable, unknownImage } from './missingLettersErrors'

export function collectImageIds(input: MissingLettersInput, files: MissingLettersImageFiles | null): string[] {
  if (input.content.format !== 'words') return []
  const ids = input.content.items.map((item) => item.imageId).filter((id): id is string => id !== null)
  if (ids.length > 0 && files === null) throw imageStorageUnavailable()
  if (new Set(ids).size !== ids.length) throw duplicateImage()
  return ids
}

export async function syncMissingLettersImages(
  images: MissingLettersImageLinks,
  quizId: string,
  teacherId: string,
  ids: string[],
): Promise<string[]> {
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw unknownImage()
  return images.detachMissing(quizId, teacherId, ids)
}

export async function discardImages(files: MissingLettersImageFiles | null, ids: string[]): Promise<void> {
  if (files === null || ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error('Missing letters image cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}
