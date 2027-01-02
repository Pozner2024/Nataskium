import {
  crosswordKey,
  generateCrosswordLayout,
  type CrosswordDraftItem,
  type CrosswordPlacedWord,
} from '@nataskium/shared/crossword'
import {
  MAX_CROSSWORD_WORDS,
  MIN_CROSSWORD_WORDS,
  crosswordDraftItemsSchema,
  crosswordInputSchema,
  type CrosswordContent,
  type CrosswordInput,
  type CrosswordResponse,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { crosswordApi, newCrosswordDraft, type CrosswordEditorDraft } from '@/entities/crossword'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_WORD_MESSAGE = 'Duplicate word'
const UNCONNECTED_WORD_MESSAGE = 'Words must form a connected crossword'
const MAX_REBUILD_SEED_TRIES = 8

function cloneDraft(draft: CrosswordEditorDraft): CrosswordEditorDraft {
  return JSON.parse(JSON.stringify(draft)) as CrosswordEditorDraft
}

function layoutSignature(layout: CrosswordContent | null): string {
  if (layout === null) return ''
  return `${layout.width}x${layout.height}:${layout.words.map((w) => `${w.row},${w.col},${w.direction}`).join('|')}`
}

function wordsSignature(items: readonly CrosswordDraftItem[]): string {
  return items.map((item) => crosswordKey(item.word)).join('|')
}

function normalizeErrorPath(raw: string): string {
  if (raw === 'content.words') return 'items'
  if (raw.startsWith('content.words.')) return `items.${raw.slice('content.words.'.length)}`
  return raw
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = normalizeErrorPath(issue.path.map(String).join('.'))
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function markDuplicateWords(items: readonly CrosswordDraftItem[], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const byKey = new Map<string, number[]>()
  items.forEach((item, index) => {
    const key = crosswordKey(item.word)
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

function syncCluesIntoLayout(layout: CrosswordContent, items: readonly CrosswordDraftItem[]): CrosswordContent {
  return {
    width: layout.width,
    height: layout.height,
    words: layout.words.map((placed, index): CrosswordPlacedWord => ({
      ...placed,
      word: items[index]?.word.normalize('NFC').trim() ?? placed.word,
      clue: items[index]?.clue.trim() ?? placed.clue,
    })),
  }
}

// Всё содержимое вместе с сеткой: currentSnapshot хранит только её подпись
function contentSnapshot(response: CrosswordResponse): string {
  const { title, showAnswers, gradingScale, customGradingScale, group, timer, hiddenFromLibrary, introTheme, content } = response
  const input = { title, showAnswers, gradingScale, customGradingScale, group, timer, hiddenFromLibrary, introTheme, content }
  const parsed = crosswordInputSchema.safeParse(input)
  return editorSnapshot(parsed.success ? parsed.data : input)
}

export const useCrosswordEditorStore = defineStore('crossword-editor', () => {
  const activity = ref<CrosswordEditorDraft>(newCrosswordDraft())
  const layout = ref<CrosswordContent | null>(null)
  const unplacedIndexes = ref<number[]>([])
  const seed = ref(1)
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)

  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: crosswordApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: contentSnapshot(response) }),
  })
  let layoutWordsSig = ''

  function currentSnapshot(): string {
    return editorSnapshot({
      title: activity.value.title.trim(),
      showAnswers: activity.value.showAnswers,
      gradingScale: activity.value.gradingScale,
      customGradingScale: activity.value.customGradingScale,
      group: activity.value.group,
      timer: activity.value.timer,
      hiddenFromLibrary: activity.value.hiddenFromLibrary,
      introTheme: activity.value.introTheme,
      items: activity.value.items.map((item) => ({ word: item.word.trim(), clue: item.clue.trim() })),
      layout: layoutSignature(layout.value),
    })
  }

  const savedSnapshot = ref(currentSnapshot())

  const isDirty = computed(() => currentSnapshot() !== savedSnapshot.value)
  const canAddWord = computed(() => activity.value.items.length < MAX_CROSSWORD_WORDS)
  const canRemoveWord = computed(() => activity.value.items.length > MIN_CROSSWORD_WORDS)

  const invalidWords = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if ((scope === 'items' || scope === 'words') && index !== undefined && !Number.isNaN(Number(index))) {
        numbers.add(Number(index) + 1)
      }
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function recomputeLayout(force = false): void {
    const items = activity.value.items
    const sig = wordsSignature(items)
    if (!force && layout.value !== null && sig === layoutWordsSig) {
      layout.value = syncCluesIntoLayout(layout.value, items)
      return
    }

    const parsedItems = crosswordDraftItemsSchema.safeParse(items.map((item) => ({ word: item.word, clue: item.clue.trim() || 'placeholder' })))
    if (!parsedItems.success) {
      layout.value = null
      unplacedIndexes.value = []
      layoutWordsSig = ''
      return
    }

    const generated = generateCrosswordLayout(
      items.map((item) => ({ word: item.word, clue: item.clue })),
      seed.value,
    )
    if (!generated.ok) {
      layout.value = null
      unplacedIndexes.value = generated.unplacedIndexes
      layoutWordsSig = ''
      return
    }

    layout.value = {
      width: generated.width,
      height: generated.height,
      words: generated.words,
    }
    unplacedIndexes.value = []
    layoutWordsSig = sig
  }

  function rebuildGrid(): void {
    const prevSig = layoutSignature(layout.value)
    const items = activity.value.items
    const parsedItems = crosswordDraftItemsSchema.safeParse(items.map((item) => ({ word: item.word, clue: item.clue.trim() || 'placeholder' })))
    if (!parsedItems.success) {
      recomputeLayout(true)
      return
    }

    for (let step = 1; step <= MAX_REBUILD_SEED_TRIES; step++) {
      const nextSeed = seed.value + step
      const generated = generateCrosswordLayout(items, nextSeed)
      if (!generated.ok) continue
      const candidate: CrosswordContent = {
        width: generated.width,
        height: generated.height,
        words: generated.words,
      }
      if (layoutSignature(candidate) !== prevSig || step === MAX_REBUILD_SEED_TRIES) {
        seed.value = nextSeed
        layout.value = candidate
        unplacedIndexes.value = []
        layoutWordsSig = wordsSignature(items)
        return
      }
    }
  }

  function addWord(): void {
    if (!canAddWord.value) return
    activity.value.items.push({ word: '', clue: '' })
  }

  function removeWord(index: number): void {
    if (!canRemoveWord.value) return
    activity.value.items.splice(index, 1)
    fieldErrors.value = {}
    recomputeLayout(true)
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: CrosswordResponse): void {
    revision = response.updatedAt
    activity.value = {
      title: response.title,
      showAnswers: response.showAnswers,
      gradingScale: response.gradingScale,
      customGradingScale: response.customGradingScale ? response.customGradingScale.map((step) => ({ ...step })) : null,
      group: response.group,
      timer: response.timer,
      hiddenFromLibrary: response.hiddenFromLibrary,
      introTheme: response.introTheme,
      items: response.content.words.map((w) => ({ word: w.word, clue: w.clue })),
    }
    layout.value = JSON.parse(JSON.stringify(response.content)) as CrosswordContent
    unplacedIndexes.value = []
    layoutWordsSig = wordsSignature(activity.value.items)
    id.value = response.id
    shareToken.value = response.shareToken
    savedSnapshot.value = currentSnapshot()
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => crosswordApi.get(activityId, accessToken))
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

  function buildValidatedInput(): CrosswordInput | null {
    const itemsParsed = crosswordDraftItemsSchema.safeParse(activity.value.items)
    if (!itemsParsed.success) {
      const mapped: Record<string, FieldError> = {}
      for (const issue of itemsParsed.error.issues) {
        const key = issue.path.length === 0 ? 'items' : `items.${issue.path.map(String).join('.')}`
        mapped[key] ??= { message: issue.message }
      }
      showFieldErrors(mapped)
      return null
    }

    recomputeLayout(false)
    if (layout.value === null) {
      const errors: Record<string, FieldError> = { items: { message: UNCONNECTED_WORD_MESSAGE } }
      for (const idx of unplacedIndexes.value) {
        errors[`items.${idx}.word`] = { message: UNCONNECTED_WORD_MESSAGE }
      }
      showFieldErrors(errors)
      return null
    }

    const candidate = {
      title: activity.value.title,
      showAnswers: activity.value.showAnswers,
      gradingScale: activity.value.gradingScale,
      customGradingScale: activity.value.customGradingScale,
      group: activity.value.group,
      timer: activity.value.timer,
      hiddenFromLibrary: activity.value.hiddenFromLibrary,
      introTheme: activity.value.introTheme,
      content: syncCluesIntoLayout(layout.value, itemsParsed.data),
    }

    const parsed = crosswordInputSchema.safeParse(candidate)
    if (!parsed.success) {
      const mapped = issuesToFieldErrors(parsed.error.issues)
      showFieldErrors(mapped)
      return null
    }

    fieldErrors.value = {}
    return parsed.data
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const input = buildValidatedInput()
    if (input === null) return false

    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const sentSnapshot = currentSnapshot()
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => crosswordApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      // Пока шёл запрос, ИИ мог добавить слова: сетка уже построена под них, на сервере их ещё нет
      if (currentSnapshot() === sentSnapshot) layout.value = response.content
      savedSnapshot.value = sentSnapshot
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

  function applyGeneratedDraft(draft: { title: string; items: CrosswordDraftItem[] }): void {
    reset()
    activity.value = cloneDraft({
      ...newCrosswordDraft(),
      title: draft.title,
      items: draft.items.slice(0, MAX_CROSSWORD_WORDS).map((item) => ({ word: item.word, clue: item.clue })),
    })
    recomputeLayout(true)
  }

  function applyInlineGenerated(payload: { title: string; items: CrosswordDraftItem[] }): { added: number } {
    if (payload.items.length === 0) return { added: 0 }
    const isAllBlank = activity.value.items.every((item) => item.word.trim() === '' && item.clue.trim() === '')
    if (isAllBlank) {
      activity.value.items = payload.items.slice(0, MAX_CROSSWORD_WORDS).map((item) => ({ word: item.word, clue: item.clue }))
      if (activity.value.title.trim() === '') activity.value.title = payload.title
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
      recomputeLayout(true)
      return { added: activity.value.items.length }
    }

    const seen = new Set(activity.value.items.map((item) => crosswordKey(item.word)).filter(Boolean))
    const remaining = Math.max(0, MAX_CROSSWORD_WORDS - activity.value.items.length)
    const toAppend: CrosswordDraftItem[] = []
    for (const item of payload.items) {
      if (toAppend.length >= remaining) break
      const key = crosswordKey(item.word)
      if (key === '' || seen.has(key)) continue
      seen.add(key)
      toAppend.push({ word: item.word, clue: item.clue })
    }
    if (toAppend.length > 0) {
      activity.value.items.push(...toAppend)
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
      recomputeLayout(true)
    }
    return { added: toAppend.length }
  }

  function reset(): void {
    activity.value = newCrosswordDraft()
    layout.value = null
    unplacedIndexes.value = []
    seed.value = 1
    layoutWordsSig = ''
    id.value = null
    revision = undefined
    updater.forget()
    shareToken.value = null
    loadStatus.value = 'idle'
    saveStatus.value = 'idle'
    fieldErrors.value = {}
    handoverId.value = null
    epoch++
    savedSnapshot.value = currentSnapshot()
  }

  watch(() => useAuthStore().loginVersion, reset, { flush: 'sync' })

  return {
    activity,
    layout,
    unplacedIndexes,
    seed,
    id,
    shareToken,
    loadStatus,
    saveStatus,
    fieldErrors,
    handoverId,
    isDirty,
    canAddWord,
    canRemoveWord,
    invalidWords,
    recomputeLayout,
    rebuildGrid,
    addWord,
    removeWord,
    errorOf,
    load,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
