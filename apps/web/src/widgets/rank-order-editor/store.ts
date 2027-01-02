import {
  DEFAULT_GROUP_SLUG,
  MAX_RANK_ORDER_ITEMS,
  MIN_RANK_ORDER_ITEMS,
  UNKNOWN_IMAGE_REASON,
  rankOrderInputSchema,
  rankOrderKey,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { UploadedImage } from '@/entities/quiz'
import { newRankOrder, rankOrderApi, type RankOrderInput, type RankOrderResponse } from '@/entities/rank-order'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'imageUnavailable' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_ITEM_MESSAGE = 'Duplicate item'

function cloneRankOrder(activity: RankOrderInput): RankOrderInput {
  return JSON.parse(JSON.stringify(activity)) as RankOrderInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function markDuplicateItems(items: RankOrderInput['items'], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const byKey = new Map<string, number[]>()
  items.forEach((item, index) => {
    const key = rankOrderKey(item.text)
    if (key !== '') byKey.set(key, [...(byKey.get(key) ?? []), index])
  })
  for (const indexes of byKey.values()) {
    if (indexes.length < 2) continue
    for (const index of indexes) {
      const path = `items.${index}.text`
      if (result[path] && result[path].message !== DUPLICATE_ITEM_MESSAGE) continue
      result[path] = { message: DUPLICATE_ITEM_MESSAGE }
    }
  }
  return result
}

function toRankOrderInput(response: RankOrderResponse): RankOrderInput {
  return {
    title: response.title,
    showAnswers: response.showAnswers,
    gradingScale: response.gradingScale,
    customGradingScale: response.customGradingScale ? response.customGradingScale.map((step) => ({ ...step })) : null,
    group: response.group,
    timer: response.timer,
    hiddenFromLibrary: response.hiddenFromLibrary,
    introTheme: response.introTheme,
    prompt: response.prompt,
    startLabel: response.startLabel,
    endLabel: response.endLabel,
    items: response.items.map((item) => ({ text: item.text, imageId: item.imageId })),
  }
}

function snapshotOf(activity: RankOrderInput): string {
  const parsed = rankOrderInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

export const useRankOrderEditorStore = defineStore('rank-order-editor', () => {
  const activity = ref<RankOrderInput>(newRankOrder())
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
    api: rankOrderApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toRankOrderInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const canAddItem = computed(() => activity.value.items.length < MAX_RANK_ORDER_ITEMS)
  const canRemoveItem = computed(() => activity.value.items.length > MIN_RANK_ORDER_ITEMS)

  const invalidItems = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'items' && index !== undefined) numbers.add(Number(index) + 1)
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function itemImageUrl(index: number): string | null {
    const imageId = activity.value.items[index]?.imageId ?? null
    if (imageId === null) return null
    return imageUrls.value[imageId] ?? null
  }

  function itemImageSource(index: number): File | null {
    const imageId = activity.value.items[index]?.imageId ?? null
    if (imageId === null) return null
    return sourceFiles.value[imageId] ?? null
  }

  function setItemImage(index: number, image: UploadedImage | null, source?: File): void {
    const item = activity.value.items[index]
    if (item === undefined) return
    if (image === null) {
      item.imageId = null
      return
    }
    item.imageId = image.id
    imageUrls.value[image.id] = image.url
    if (source !== undefined) sourceFiles.value[image.id] = source
  }

  function addItem(): void {
    if (!canAddItem.value) return
    activity.value.items.push({ text: '', imageId: null })
  }

  function removeItem(index: number): void {
    if (!canRemoveItem.value) return
    activity.value.items.splice(index, 1)
    fieldErrors.value = {}
  }

  function moveItem(fromIndex: number, toIndex: number): void {
    const items = activity.value.items
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
      return
    }
    const [moved] = items.splice(fromIndex, 1)
    if (moved === undefined) return
    items.splice(toIndex, 0, moved)
    fieldErrors.value = {}
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: RankOrderResponse): void {
    revision = response.updatedAt
    const input = toRankOrderInput(response)
    activity.value = input
    id.value = response.id
    shareToken.value = response.shareToken
    const urls: Record<string, string> = {}
    for (const item of response.items) {
      if (item.imageId !== null && item.imageUrl !== null) {
        urls[item.imageId] = item.imageUrl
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
      const response = await authorizedRequest((accessToken) => rankOrderApi.get(activityId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>): void {
    fieldErrors.value = markDuplicateItems(activity.value.items, errors)
    saveStatus.value = 'invalid'
  }

  function validate(): boolean {
    const parsed = rankOrderInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = rankOrderInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneRankOrder(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => rankOrderApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      for (const item of response.items) {
        if (item.imageId !== null && item.imageUrl !== null) {
          imageUrls.value[item.imageId] = item.imageUrl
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

  function applyGeneratedDraft(draft: Omit<RankOrderInput, 'group' | 'showAnswers' | 'gradingScale' | 'customGradingScale'>): void {
    reset()
    activity.value = cloneRankOrder({
      ...draft,
      showAnswers: true,
      gradingScale: null,
      customGradingScale: null,
      group: DEFAULT_GROUP_SLUG,
    })
  }

  // При AI-догенерации в редакторе заменяем список целиком (порядок элементов образует единую шкалу)
  function applyInlineGenerated(payload: {
    title: string
    prompt: string
    startLabel: string
    endLabel: string
    items: RankOrderInput['items']
  }): void {
    if (payload.items.length === 0) return
    activity.value.items = payload.items.slice(0, MAX_RANK_ORDER_ITEMS).map((item) => ({ text: item.text, imageId: null }))
    if (activity.value.title.trim() === '') activity.value.title = payload.title
    activity.value.prompt = payload.prompt
    activity.value.startLabel = payload.startLabel
    activity.value.endLabel = payload.endLabel
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function reset(): void {
    activity.value = newRankOrder()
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
    canAddItem,
    canRemoveItem,
    invalidItems,
    itemImageUrl,
    itemImageSource,
    setItemImage,
    addItem,
    removeItem,
    moveItem,
    errorOf,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
