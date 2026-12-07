import type { ShortAnswerInput } from '@nataskium/shared/schemas'
import type { ShortAnswerImageFiles, ShortAnswerImageLinks } from '../types'
import { duplicateImage, imageStorageUnavailable, unknownImage } from './shortAnswerErrors'

export function collectImageIds(input: ShortAnswerInput, files: ShortAnswerImageFiles | null): string[] {
  const ids = input.questions.map((question) => question.imageId).filter((id): id is string => id !== null)
  if (ids.length > 0 && files === null) throw imageStorageUnavailable()
  if (new Set(ids).size !== ids.length) throw duplicateImage()
  return ids
}

export async function syncShortAnswerImages(
  images: ShortAnswerImageLinks,
  quizId: string,
  teacherId: string,
  ids: string[],
): Promise<string[]> {
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw unknownImage()
  return images.detachMissing(quizId, teacherId, ids)
}

export async function discardImages(files: ShortAnswerImageFiles | null, ids: string[]): Promise<void> {
  if (files === null || ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error('Short answer image cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}
