import { type ComboInput, type ComboResponse, type ComboResponseBlock, comboWriteInputSchema } from '@nataskium/shared/schemas'
import type { ImageUrl } from '../../../shared/application'
import { type ActivityRouterAccess, activityResponseBase, imageUrlOf, makeActivityRouter } from '../../../shared/presentation'
import { assertNever } from '../../../shared/utils'
import { comboErrors } from '../application/comboUseCases'
import type { StoredCombo } from '../types'

export const COMBO_ROUTES_BASE_PATH = '/api/combo'

export type ComboRouterDeps = ActivityRouterAccess & {
  getCombo: (teacherId: string, id: string) => Promise<StoredCombo>
  createCombo: (teacherId: string, input: ComboInput) => Promise<StoredCombo>
  updateCombo: (teacherId: string, id: string, input: ComboInput, expectedRevision?: Date) => Promise<StoredCombo>
  deleteCombo: (teacherId: string, id: string) => Promise<void>
  imageUrl: ImageUrl
}

function toResponseBlock(block: StoredCombo['blocks'][number], imageUrl: ImageUrl): ComboResponseBlock {
  switch (block.kind) {
    case 'quiz':
      return {
        kind: 'quiz',
        question: {
          text: block.question.text,
          imageId: block.question.imageId,
          imageUrl: imageUrlOf(imageUrl, block.question.imageId),
          options: block.question.options.map((option) => ({
            text: option.text,
            isCorrect: option.isCorrect,
            imageId: option.imageId,
            imageUrl: imageUrlOf(imageUrl, option.imageId),
          })),
        },
      }
    case 'truefalse':
      return { kind: 'truefalse', item: { statement: block.item.statement, answer: block.item.answer } }
    case 'shortanswer':
      return {
        kind: 'shortanswer',
        question: {
          text: block.question.text,
          imageId: block.question.imageId,
          imageUrl: imageUrlOf(imageUrl, block.question.imageId),
          answers: block.question.answers,
        },
      }
    case 'anagram':
      return { kind: 'anagram', item: { word: block.item.word, hint: block.item.hint } }
    case 'missingletters':
      return {
        kind: 'missingletters',
        answerMode: block.answerMode,
        item: {
          word: block.item.word,
          hint: block.item.hint,
          imageId: block.item.imageId,
          imageUrl: imageUrlOf(imageUrl, block.item.imageId),
          gaps: block.item.gaps,
        },
      }
    case 'rankorder':
      return {
        kind: 'rankorder',
        content: {
          prompt: block.content.prompt,
          startLabel: block.content.startLabel,
          endLabel: block.content.endLabel,
          items: block.content.items.map((item) => ({
            text: item.text,
            imageId: item.imageId,
            imageUrl: imageUrlOf(imageUrl, item.imageId),
          })),
        },
      }
    default:
      return assertNever(block)
  }
}

function toComboResponse(activity: StoredCombo, imageUrl: ImageUrl): ComboResponse {
  return {
    ...activityResponseBase(activity),
    shuffleQuestions: activity.shuffleQuestions,
    blocks: activity.blocks.map((block) => toResponseBlock(block, imageUrl)),
  }
}

export function makeComboRouter({ getCombo, createCombo, updateCombo, deleteCombo, imageUrl, ...access }: ComboRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getCombo,
    create: createCombo,
    update: updateCombo,
    remove: deleteCombo,
    // Строже схемы хранения: старые задания с одинаковыми вариантами читаются, но сохранить такие нельзя
    inputSchema: comboWriteInputSchema,
    notFound: comboErrors.notFound,
    toResponse: (activity) => toComboResponse(activity, imageUrl),
  })
}
