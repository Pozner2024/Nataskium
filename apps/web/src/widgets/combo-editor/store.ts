import {
  extractGapAnswers,
  normalizeMissingLettersAnswer,
  remapGapsOnTextEdit,
  suggestDistractors,
} from '@nataskium/shared/missing-letters'
import {
  DEFAULT_GROUP_SLUG,
  MAX_COMBO_BLOCKS,
  MAX_MISSING_LETTERS_DISTRACTORS,
  MAX_OPTIONS,
  MAX_RANK_ORDER_ITEMS,
  MAX_SHORT_ANSWER_VARIANTS,
  MIN_OPTIONS,
  MIN_RANK_ORDER_ITEMS,
  UNKNOWN_IMAGE_REASON,
  comboInputSchema,
  comboWriteInputSchema,
  type MissingLettersAnswerMode,
  type MissingLettersGap,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, toRaw, watch } from 'vue'
import {
  comboApi,
  createEmptyComboBlock,
  newCombo,
  type ComboBlock,
  type ComboBlockKind,
  type ComboInput,
  type ComboResponse,
} from '@/entities/combo'
import type { UploadedImage } from '@/entities/quiz'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'imageUnavailable' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const EMPTY_STARTER_BLOCKS = JSON.stringify(newCombo().blocks)

function cloneCombo(activity: ComboInput): ComboInput {
  return JSON.parse(JSON.stringify(activity)) as ComboInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function toComboInput(response: ComboResponse): ComboInput {
  return {
    title: response.title,
    showAnswers: response.showAnswers,
    shuffleQuestions: Boolean(response.shuffleQuestions),
    gradingScale: response.gradingScale,
    customGradingScale: response.customGradingScale ? response.customGradingScale.map((step) => ({ ...step })) : null,
    group: response.group,
    timer: response.timer,
    hiddenFromLibrary: response.hiddenFromLibrary,
    introTheme: response.introTheme,
    blocks: response.blocks.map((block): ComboBlock => {
      if (block.kind === 'quiz') {
        return {
          kind: 'quiz',
          question: {
            text: block.question.text,
            imageId: block.question.imageId,
            options: block.question.options.map((option) => ({
              text: option.text,
              isCorrect: option.isCorrect,
              imageId: option.imageId,
            })),
          },
        }
      }
      if (block.kind === 'shortanswer') {
        return {
          kind: 'shortanswer',
          question: {
            text: block.question.text,
            imageId: block.question.imageId,
            answers: [...block.question.answers],
          },
        }
      }
      if (block.kind === 'truefalse') {
        return { kind: 'truefalse', item: { ...block.item } }
      }
      if (block.kind === 'anagram') {
        return { kind: 'anagram', item: { ...block.item } }
      }
      if (block.kind === 'missingletters') {
        return {
          kind: 'missingletters',
          answerMode: block.answerMode,
          item: {
            word: block.item.word,
            hint: block.item.hint,
            imageId: block.item.imageId,
            gaps: block.item.gaps.map((gap) => ({ ...gap, distractors: [...gap.distractors] })),
          },
        }
      }
      return {
        kind: 'rankorder',
        content: {
          prompt: block.content.prompt,
          startLabel: block.content.startLabel,
          endLabel: block.content.endLabel,
          items: block.content.items.map((item) => ({ text: item.text, imageId: item.imageId })),
        },
      }
    }),
  }
}

function snapshotOf(activity: ComboInput): string {
  const parsed = comboInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

function collectResponseUrls(response: ComboResponse): Record<string, string> {
  const urls: Record<string, string> = {}
  for (const block of response.blocks) {
    if (block.kind === 'quiz') {
      if (block.question.imageId && block.question.imageUrl) urls[block.question.imageId] = block.question.imageUrl
      for (const option of block.question.options) {
        if (option.imageId && option.imageUrl) urls[option.imageId] = option.imageUrl
      }
    } else if (block.kind === 'shortanswer') {
      if (block.question.imageId && block.question.imageUrl) urls[block.question.imageId] = block.question.imageUrl
    } else if (block.kind === 'missingletters') {
      if (block.item.imageId && block.item.imageUrl) urls[block.item.imageId] = block.item.imageUrl
    } else if (block.kind === 'rankorder') {
      for (const item of block.content.items) {
        if (item.imageId && item.imageUrl) urls[item.imageId] = item.imageUrl
      }
    }
  }
  return urls
}

export const useComboEditorStore = defineStore('combo-editor', () => {
  const activity = ref<ComboInput>(newCombo())
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)
  const imageUrls = ref<Record<string, string>>({})
  const sourceFiles = ref<Record<string, File>>({})
  // Неверные варианты на время ответа с клавиатуры. Блоки переставляют, поэтому ключ — сам блок, а не его номер
  const savedDistractors = new WeakMap<object, Map<string, string[]>>()
  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: comboApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toComboInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const canAddBlock = computed(() => activity.value.blocks.length < MAX_COMBO_BLOCKS)
  const canRemoveBlock = computed(() => activity.value.blocks.length > 0)
  const hasUntouchedStarterBlocks = computed(() => (
    id.value === null && JSON.stringify(activity.value.blocks) === EMPTY_STARTER_BLOCKS
  ))
  const remainingBlocksForAi = computed(() => (
    hasUntouchedStarterBlocks.value ? MAX_COMBO_BLOCKS : Math.max(0, MAX_COMBO_BLOCKS - activity.value.blocks.length)
  ))

  const invalidBlocks = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'blocks' && index !== undefined) numbers.add(Number(index) + 1)
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function imageUrlOf(imageId: string | null): string | null {
    if (imageId === null) return null
    return imageUrls.value[imageId] ?? null
  }

  function imageSourceOf(imageId: string | null): File | null {
    if (imageId === null) return null
    return sourceFiles.value[imageId] ?? null
  }

  function registerImage(image: UploadedImage, source?: File): void {
    imageUrls.value[image.id] = image.url
    if (source !== undefined) sourceFiles.value[image.id] = source
  }

  function setBlockImage(blockIndex: number, image: UploadedImage | null, source?: File): void {
    const block = activity.value.blocks[blockIndex]
    if (!block) return
    if (block.kind === 'quiz' || block.kind === 'shortanswer') {
      block.question.imageId = image === null ? null : image.id
    } else if (block.kind === 'missingletters') {
      block.item.imageId = image === null ? null : image.id
    } else {
      return
    }
    if (image !== null) registerImage(image, source)
  }

  function setRankOrderItemImage(blockIndex: number, itemIndex: number, image: UploadedImage | null, source?: File): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'rankorder') return
    const item = block.content.items[itemIndex]
    if (!item) return
    item.imageId = image === null ? null : image.id
    if (image !== null) registerImage(image, source)
  }

  function addRankOrderItem(blockIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'rankorder' || block.content.items.length >= MAX_RANK_ORDER_ITEMS) return
    block.content.items.push({ text: '', imageId: null })
  }

  function removeRankOrderItem(blockIndex: number, itemIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'rankorder' || block.content.items.length <= MIN_RANK_ORDER_ITEMS) return
    block.content.items.splice(itemIndex, 1)
    fieldErrors.value = {}
  }

  function moveRankOrderItem(blockIndex: number, fromIndex: number, toIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'rankorder') return
    const items = block.content.items
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) return
    const [moved] = items.splice(fromIndex, 1)
    if (!moved) return
    items.splice(toIndex, 0, moved)
    fieldErrors.value = {}
  }

  function syncMissingLettersDistractors(word: string, gaps: MissingLettersGap[], answerMode: MissingLettersAnswerMode): MissingLettersGap[] {
    if (answerMode === 'keyboard') return gaps.map((gap) => ({ ...gap, distractors: [] }))
    const expected = extractGapAnswers(word, gaps)
    return gaps.map((gap, index) => ({
      ...gap,
      distractors: gap.distractors.length > 0 ? [...gap.distractors] : suggestDistractors(expected[index] ?? ''),
    }))
  }

  function gapKeys(word: string, gaps: MissingLettersGap[]): string[] {
    const answers = extractGapAnswers(word, gaps)
    return gaps.map((gap, index) => `${gap.start}:${gap.end}:${normalizeMissingLettersAnswer(answers[index] ?? '')}`)
  }

  function setMissingLettersAnswerMode(blockIndex: number, mode: MissingLettersAnswerMode): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'missingletters' || block.answerMode === mode) return
    const { word, gaps } = block.item
    const keys = gapKeys(word, gaps)
    if (mode === 'keyboard') {
      savedDistractors.set(toRaw(block), new Map(gaps.map((gap, index) => [keys[index]!, [...gap.distractors]])))
    } else {
      const saved = savedDistractors.get(toRaw(block))
      gaps.forEach((gap, index) => {
        gap.distractors = [...(saved?.get(keys[index]!) ?? gap.distractors)]
      })
    }
    block.answerMode = mode
    block.item.gaps = syncMissingLettersDistractors(block.item.word, block.item.gaps, mode)
    fieldErrors.value = {}
  }

  function setMissingLettersWord(blockIndex: number, nextWord: string): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'missingletters') return
    const remapped = remapGapsOnTextEdit(block.item.word, nextWord, block.item.gaps)
    block.item.word = nextWord
    block.item.gaps = syncMissingLettersDistractors(nextWord, remapped, block.answerMode)
  }

  function setMissingLettersGaps(blockIndex: number, nextGaps: MissingLettersGap[]): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'missingletters') return
    block.item.gaps = syncMissingLettersDistractors(block.item.word, nextGaps, block.answerMode)
  }

  function setMissingLettersDistractor(blockIndex: number, gapIndex: number, distractorIndex: number, value: string): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'missingletters') return
    const gap = block.item.gaps[gapIndex]
    if (!gap) return
    gap.distractors[distractorIndex] = value
  }

  function addMissingLettersDistractor(blockIndex: number, gapIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'missingletters') return
    const gap = block.item.gaps[gapIndex]
    if (!gap || gap.distractors.length >= MAX_MISSING_LETTERS_DISTRACTORS) return
    gap.distractors.push('')
  }

  function removeMissingLettersDistractor(blockIndex: number, gapIndex: number, distractorIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'missingletters') return
    const gap = block.item.gaps[gapIndex]
    if (!gap || gap.distractors.length <= 1) return
    gap.distractors.splice(distractorIndex, 1)
  }

  function addBlock(kind: ComboBlockKind): void {
    if (!canAddBlock.value) return
    activity.value.blocks.push(createEmptyComboBlock(kind))
  }

  function removeBlock(index: number): void {
    const { blocks } = activity.value
    if (!Number.isInteger(index) || index < 0 || index >= blocks.length) return
    blocks.splice(index, 1)
    fieldErrors.value = {}
  }

  function moveBlock(fromIndex: number, toIndex: number): void {
    const blocks = activity.value.blocks
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= blocks.length || toIndex >= blocks.length) {
      return
    }
    const [moved] = blocks.splice(fromIndex, 1)
    if (!moved) return
    blocks.splice(toIndex, 0, moved)
    fieldErrors.value = {}
  }

  function addQuizOption(blockIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'quiz' || block.question.options.length >= MAX_OPTIONS) return
    block.question.options.push({ text: '', isCorrect: false, imageId: null })
  }

  function canRemoveQuizOption(blockIndex: number, optionIndex: number): boolean {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'quiz') return false
    const { options } = block.question
    if (!options[optionIndex] || options.length <= MIN_OPTIONS) return false
    const rest = options.filter((_, index) => index !== optionIndex)
    return rest.some((option) => option.isCorrect) && rest.some((option) => !option.isCorrect)
  }

  function removeQuizOption(blockIndex: number, optionIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'quiz' || !canRemoveQuizOption(blockIndex, optionIndex)) return
    block.question.options.splice(optionIndex, 1)
    fieldErrors.value = {}
  }

  function addShortAnswerSynonym(blockIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'shortanswer' || block.question.answers.length >= MAX_SHORT_ANSWER_VARIANTS) return
    block.question.answers.push('')
  }

  function removeShortAnswerSynonym(blockIndex: number): void {
    const block = activity.value.blocks[blockIndex]
    if (!block || block.kind !== 'shortanswer' || block.question.answers.length <= 1) return
    block.question.answers.splice(1)
    const key = `blocks.${blockIndex}.question.answers.1`
    fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([entryKey]) => entryKey !== key))
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: ComboResponse): void {
    revision = response.updatedAt
    const input = toComboInput(response)
    activity.value = input
    id.value = response.id
    shareToken.value = response.shareToken
    imageUrls.value = collectResponseUrls(response)
    sourceFiles.value = {}
    savedSnapshot.value = snapshotOf(input)
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => comboApi.get(activityId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>): void {
    fieldErrors.value = errors
    saveStatus.value = 'invalid'
  }

  function validate(): boolean {
    const parsed = comboWriteInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = comboWriteInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneCombo(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => comboApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      Object.assign(imageUrls.value, collectResponseUrls(response))
      savedSnapshot.value = editorSnapshot(input)
      loadStatus.value = 'ready'
      saveStatus.value = 'saved'
      return true
    } catch (error) {
      if (startedEpoch !== epoch) return false
      handleSaveError(error)
      return false
    }
  }

  function handleSaveError(error: unknown): void {
    if (!(error instanceof ApiError)) {
      saveStatus.value = 'failed'
      return
    }
    if (error.status === CONFLICT_STATUS) saveStatus.value = 'limitReached'
    else if (isActivityRevisionConflict(error.status)) saveStatus.value = 'conflict'
    else if (error.status === BAD_REQUEST_STATUS && error.reason === UNKNOWN_IMAGE_REASON) saveStatus.value = 'imageUnavailable'
    else if (error.status === BAD_REQUEST_STATUS && error.issues.length > 0) showFieldErrors(issuesToFieldErrors(error.issues))
    else saveStatus.value = 'failed'
  }

  function applyGeneratedDraft(draft: Omit<ComboInput, 'group' | 'customGradingScale' | 'shuffleQuestions'>): void {
    reset()
    activity.value = cloneCombo({
      ...draft,
      shuffleQuestions: false,
      customGradingScale: null,
      group: DEFAULT_GROUP_SLUG,
    })
  }

  function applyInlineGenerated(payload: { title: string; blocks: ComboBlock[] }): void {
    const incoming = payload.blocks.slice(0, remainingBlocksForAi.value)
    if (incoming.length === 0) return
    if (hasUntouchedStarterBlocks.value) activity.value.blocks = incoming
    else activity.value.blocks.push(...incoming)
    if (activity.value.title.trim() === '') activity.value.title = payload.title
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function reset(): void {
    activity.value = newCombo()
    id.value = null
    revision = undefined
    updater.forget()
    shareToken.value = null
    loadStatus.value = 'idle'
    saveStatus.value = 'idle'
    fieldErrors.value = {}
    handoverId.value = null
    imageUrls.value = {}
    sourceFiles.value = {}
    epoch++
    savedSnapshot.value = editorSnapshot(activity.value)
  }

  watch(() => useAuthStore().loginVersion, reset, { flush: 'sync' })

  return {
    activity,
    id,
    shareToken,
    loadStatus,
    saveStatus,
    fieldErrors,
    handoverId,
    isDirty,
    canAddBlock,
    canRemoveBlock,
    remainingBlocksForAi,
    invalidBlocks,
    imageUrlOf,
    imageSourceOf,
    setBlockImage,
    setRankOrderItemImage,
    addRankOrderItem,
    removeRankOrderItem,
    moveRankOrderItem,
    setMissingLettersAnswerMode,
    setMissingLettersWord,
    setMissingLettersGaps,
    setMissingLettersDistractor,
    addMissingLettersDistractor,
    removeMissingLettersDistractor,
    addBlock,
    removeBlock,
    moveBlock,
    addQuizOption,
    canRemoveQuizOption,
    removeQuizOption,
    addShortAnswerSynonym,
    removeShortAnswerSynonym,
    errorOf,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
