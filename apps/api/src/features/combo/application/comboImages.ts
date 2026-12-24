import type { ComboInput } from '@nataskium/shared/schemas'
import { requireUsableImages } from '../../../shared/application'
import { assertNever } from '../../../shared/utils'
import type { ComboImageFiles } from '../types'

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
  requireUsableImages(ids, files)
  return ids
}
