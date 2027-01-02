import {
  DEFAULT_GROUP_SLUG,
  MAX_FLIP_PAIRS,
  MIN_FLIP_PAIRS,
  UNKNOWN_IMAGE_REASON,
  flipPairsInputSchema,
  flipPairsKey,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { flipPairsApi, newFlipPairs, type FlipPairsInput, type FlipPairsResponse } from '@/entities/flip-pairs'
import type { UploadedImage } from '@/entities/quiz'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'imageUnavailable' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_CARD_MESSAGE = 'Duplicate card'

function cloneFlipPairs(activity: FlipPairsInput): FlipPairsInput {
  return JSON.parse(JSON.stringify(activity)) as FlipPairsInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function markDuplicateCards(cards: FlipPairsInput['cards'], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const byKey = new Map<string, number[]>()
  cards.forEach((card, index) => {
    if (card.imageId !== null) return
    const key = flipPairsKey(card.text)
    if (key !== '') byKey.set(key, [...(byKey.get(key) ?? []), index])
  })
  for (const indexes of byKey.values()) {
    if (indexes.length < 2) continue
    for (const index of indexes) {
      const path = `cards.${index}.text`
      if (result[path] && result[path].message !== DUPLICATE_CARD_MESSAGE) continue
      result[path] = { message: DUPLICATE_CARD_MESSAGE }
    }
  }
  return result
}

function toFlipPairsInput(response: FlipPairsResponse): FlipPairsInput {
  return {
    title: response.title,
    showAnswers: response.showAnswers,
    gradingScale: response.gradingScale,
    group: response.group,
    timer: response.timer,
    hiddenFromLibrary: response.hiddenFromLibrary,
    introTheme: response.introTheme,
    cards: response.cards.map((card) => ({ text: card.text, imageId: card.imageId })),
  }
}

function snapshotOf(activity: FlipPairsInput): string {
  const parsed = flipPairsInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

export const useFlipPairsEditorStore = defineStore('flip-pairs-editor', () => {
  const activity = ref<FlipPairsInput>(newFlipPairs())
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)
  const imageUrls = ref<Record<string, string>>({})
  const sourceFiles = ref<Record<string, File>>({})
  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: flipPairsApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toFlipPairsInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const canAddCard = computed(() => activity.value.cards.length < MAX_FLIP_PAIRS)
  const canRemoveCard = computed(() => activity.value.cards.length > MIN_FLIP_PAIRS)

  const invalidCards = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'cards' && index !== undefined) numbers.add(Number(index) + 1)
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function cardImageUrl(index: number): string | null {
    const imageId = activity.value.cards[index]?.imageId ?? null
    if (imageId === null) return null
    return imageUrls.value[imageId] ?? null
  }

  function cardImageSource(index: number): File | null {
    const imageId = activity.value.cards[index]?.imageId ?? null
    if (imageId === null) return null
    return sourceFiles.value[imageId] ?? null
  }

  function setCardImage(index: number, image: UploadedImage | null, source?: File): void {
    const card = activity.value.cards[index]
    if (card === undefined) return
    if (image === null) {
      card.imageId = null
      return
    }
    card.imageId = image.id
    imageUrls.value[image.id] = image.url
    if (source !== undefined) sourceFiles.value[image.id] = source
  }

  function addCard(): void {
    if (!canAddCard.value) return
    activity.value.cards.push({ text: '', imageId: null })
  }

  function removeCard(index: number): void {
    if (!canRemoveCard.value) return
    activity.value.cards.splice(index, 1)
    fieldErrors.value = {}
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: FlipPairsResponse): void {
    revision = response.updatedAt
    const input = toFlipPairsInput(response)
    activity.value = input
    id.value = response.id
    shareToken.value = response.shareToken
    const urls: Record<string, string> = {}
    for (const card of response.cards) {
      if (card.imageId !== null && card.imageUrl !== null) {
        urls[card.imageId] = card.imageUrl
      }
    }
    imageUrls.value = urls
    sourceFiles.value = {}
    savedSnapshot.value = snapshotOf(input)
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => flipPairsApi.get(activityId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>): void {
    fieldErrors.value = markDuplicateCards(activity.value.cards, errors)
    saveStatus.value = 'invalid'
  }

  function validate(): boolean {
    const parsed = flipPairsInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = flipPairsInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneFlipPairs(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => flipPairsApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      for (const card of response.cards) {
        if (card.imageId !== null && card.imageUrl !== null) {
          imageUrls.value[card.imageId] = card.imageUrl
        }
      }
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

  function applyGeneratedDraft(draft: Omit<FlipPairsInput, 'group' | 'showAnswers' | 'gradingScale'>): void {
    reset()
    activity.value = cloneFlipPairs({
      ...draft,
      showAnswers: false,
      gradingScale: null,
      group: DEFAULT_GROUP_SLUG,
    })
  }

  function applyInlineGenerated(payload: { title: string; cards: FlipPairsInput['cards'] }): { added: number } {
    if (payload.cards.length === 0) return { added: 0 }
    const isAllBlank = activity.value.cards.every((card) => card.text.trim() === '' && card.imageId === null)
    if (isAllBlank) {
      activity.value.cards = payload.cards.slice(0, MAX_FLIP_PAIRS).map((card) => ({ text: card.text, imageId: null }))
      if (activity.value.title.trim() === '') activity.value.title = payload.title
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
      return { added: activity.value.cards.length }
    }

    const seen = new Set(
      activity.value.cards
        .filter((card) => card.imageId === null)
        .map((card) => flipPairsKey(card.text))
        .filter(Boolean),
    )
    const remaining = Math.max(0, MAX_FLIP_PAIRS - activity.value.cards.length)
    const toAppend: FlipPairsInput['cards'] = []
    for (const card of payload.cards) {
      if (toAppend.length >= remaining) break
      const key = flipPairsKey(card.text)
      if (key === '' || seen.has(key)) continue
      seen.add(key)
      toAppend.push({ text: card.text, imageId: null })
    }
    if (toAppend.length > 0) {
      activity.value.cards.push(...toAppend)
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
    }
    return { added: toAppend.length }
  }

  function reset(): void {
    activity.value = newFlipPairs()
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
    canAddCard,
    canRemoveCard,
    invalidCards,
    cardImageUrl,
    cardImageSource,
    setCardImage,
    addCard,
    removeCard,
    errorOf,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
