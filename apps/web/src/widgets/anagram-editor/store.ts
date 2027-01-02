import {
  DEFAULT_GROUP_SLUG,
  MAX_ANAGRAM_ITEMS,
  MIN_ANAGRAM_ITEMS,
  anagramInputSchema,
  anagramKey,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { anagramApi, newAnagram, type AnagramInput, type AnagramResponse } from '@/entities/anagram'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_WORD_MESSAGE = 'Duplicate word'

function cloneAnagram(activity: AnagramInput): AnagramInput {
  return JSON.parse(JSON.stringify(activity)) as AnagramInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function markDuplicateWords(items: AnagramInput['items'], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const byKey = new Map<string, number[]>()
  items.forEach((item, index) => {
    const key = anagramKey(item.word)
    if (key !== '') byKey.set(key, [...(byKey.get(key) ?? []), index])
  })
  for (const indexes of byKey.values()) {
    if (indexes.length < 2) continue
    for (const index of indexes) {
      const path = `items.${index}.word`
      if (result[path] && result[path].message !== DUPLICATE_WORD_MESSAGE) continue
      result[path] = { message: DUPLICATE_WORD_MESSAGE }
    }
  }
  return result
}

function toAnagramInput(response: AnagramResponse): AnagramInput {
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
    items: response.items.map((item) => ({ word: item.word, hint: item.hint })),
  }
}

function snapshotOf(activity: AnagramInput): string {
  const parsed = anagramInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

export const useAnagramEditorStore = defineStore('anagram-editor', () => {
  const activity = ref<AnagramInput>(newAnagram())
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)
  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: anagramApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toAnagramInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const canAddItem = computed(() => activity.value.items.length < MAX_ANAGRAM_ITEMS)
  const canRemoveItem = computed(() => activity.value.items.length > MIN_ANAGRAM_ITEMS)

  const invalidItems = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'items' && index !== undefined) numbers.add(Number(index) + 1)
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function addItem(): void {
    if (!canAddItem.value) return
    activity.value.items.push({ word: '', hint: '' })
  }

  function removeItem(index: number): void {
    if (!canRemoveItem.value) return
    activity.value.items.splice(index, 1)
    fieldErrors.value = {}
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: AnagramResponse): void {
    revision = response.updatedAt
    const input = toAnagramInput(response)
    activity.value = input
    id.value = response.id
    shareToken.value = response.shareToken
    savedSnapshot.value = snapshotOf(input)
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => anagramApi.get(activityId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>): void {
    fieldErrors.value = markDuplicateWords(activity.value.items, errors)
    saveStatus.value = 'invalid'
  }

  function validate(): boolean {
    const parsed = anagramInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = anagramInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneAnagram(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => anagramApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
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
    else if (error.status === BAD_REQUEST_STATUS && error.issues.length > 0) showFieldErrors(issuesToFieldErrors(error.issues))
    else saveStatus.value = 'failed'
  }

  function applyGeneratedDraft(draft: Omit<AnagramInput, 'group' | 'customGradingScale' | 'shuffleQuestions'>): void {
    reset()
    activity.value = cloneAnagram({ ...draft, shuffleQuestions: false, customGradingScale: null, group: DEFAULT_GROUP_SLUG })
  }

  function applyInlineGenerated(payload: { title: string; items: AnagramInput['items'] }): { added: number } {
    if (payload.items.length === 0) return { added: 0 }
    const isAllBlank = activity.value.items.every((item) => item.word.trim() === '' && item.hint.trim() === '')
    if (isAllBlank) {
      activity.value.items = payload.items.slice(0, MAX_ANAGRAM_ITEMS).map((item) => ({ word: item.word, hint: item.hint }))
      if (activity.value.title.trim() === '') activity.value.title = payload.title
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
      return { added: activity.value.items.length }
    }

    const seen = new Set(activity.value.items.map((item) => anagramKey(item.word)).filter(Boolean))
    const remaining = Math.max(0, MAX_ANAGRAM_ITEMS - activity.value.items.length)
    const toAppend: AnagramInput['items'] = []
    for (const item of payload.items) {
      if (toAppend.length >= remaining) break
      const key = anagramKey(item.word)
      if (seen.has(key)) continue
      seen.add(key)
      toAppend.push({ word: item.word, hint: item.hint })
    }
    if (toAppend.length > 0) {
      activity.value.items.push(...toAppend)
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
    }
    return { added: toAppend.length }
  }

  function reset(): void {
    activity.value = newAnagram()
    id.value = null
    revision = undefined
    updater.forget()
    shareToken.value = null
    loadStatus.value = 'idle'
    saveStatus.value = 'idle'
    fieldErrors.value = {}
    handoverId.value = null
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
    addItem,
    removeItem,
    errorOf,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
