import type { ComboInput } from '@nataskium/shared/schemas'
import { assertNever } from '../../../shared/utils'
import type { ComboImageFiles, ComboImageLinks } from '../types'
import { duplicateImage, imageStorageUnavailable, unknownImage } from './comboErrors'

export function collectComboImageIds(input: ComboInput, files: ComboImageFiles | null): string[] {
  const ids: string[] = []
  for (const block of input.blocks) {
    switch (block.kind) {
      case 'quiz':
        if (block.question.imageId !== null) ids.push(block.question.imageId)
        for (const option of block.question.options) {
          if (option.imageId !== null) ids.push(option.imageId)
        }
        break
      case 'shortanswer':
        if (block.question.imageId !== null) ids.push(block.question.imageId)
        break
      case 'missingletters':
        if (block.item.imageId !== null) ids.push(block.item.imageId)
        break
      case 'rankorder':
        for (const item of block.content.items) {
          if (item.imageId !== null) ids.push(item.imageId)
        }
        break
      case 'truefalse':
      case 'anagram':
        break
      default:
        assertNever(block)
    }
  }
  if (ids.length > 0 && files === null) throw imageStorageUnavailable()
  if (new Set(ids).size !== ids.length) throw duplicateImage()
  return ids
}

export async function syncComboImages(
  images: ComboImageLinks,
  quizId: string,
  teacherId: string,
  ids: string[],
): Promise<string[]> {
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw unknownImage()
  return images.detachMissing(quizId, teacherId, ids)
}

export async function discardImages(files: ComboImageFiles | null, ids: string[]): Promise<void> {
  if (files === null || ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error('Combo image cleanup failed', error instanceof Error ? error.name : 'unknown')
  }
}
