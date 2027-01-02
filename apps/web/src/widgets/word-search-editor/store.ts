import {
  MAX_WORD_SEARCH_WORDS,
  MIN_WORD_SEARCH_WORDS,
  type WordSearchContent,
  type WordSearchInput,
  type WordSearchResponse,
  wordSearchDraftWordsSchema,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import { generateWordSearchLayout, wordSearchKey } from '@nataskium/shared/word-search'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { newWordSearchDraft, wordSearchApi, type WordSearchEditorDraft } from '@/entities/word-search'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_WORD_MESSAGE = 'Duplicate word'
const UNPLACED_WORDS_MESSAGE = 'Could not place all words in grid'
const MAX_REBUILD_SEED_TRIES = 8

function layoutSignature(layout: WordSearchContent | null): string {
  if (layout === null) return ''
  return `${layout.width}x${layout.height}:${layout.allowDiagonals}:${layout.words.map((w) => `${w.row},${w.col},${w.direction}`).join('|')}`
}

function wordsSignature(words: readonly string[], allowDiagonals: boolean): string {
  return JSON.stringify([allowDiagonals, words.map((word) => word.trim().normalize('NFC'))])
}

function normalizeErrorPath(raw: string): string {
  if (raw === 'content.words') return 'words'
  if (raw.startsWith('content.words.')) {
    const rest = raw.slice('content.words.'.length)
    return `words.${rest.replace(/\.word$/, '')}`
  }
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

function markDuplicateWords(words: readonly string[], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const byKey = new Map<string, number[]>()
  words.forEach((word, index) => {
    const key = wordSearchKey(word)
    if (key !== '') byKey.set(key, [...(byKey.get(key) ?? []), index])
  })
  for (const indexes of byKey.values()) {
    if (indexes.length < 2) continue
    for (const index of indexes) {
      const path = `words.${index}`
      if (result[path] && result[path].message !== DUPLICATE_WORD_MESSAGE) continue
      result[path] = { message: DUPLICATE_WORD_MESSAGE }
    }
  }
  return result
}

// Всё содержимое вместе с сеткой: currentSnapshot хранит только её подпись
function contentSnapshot(response: WordSearchResponse): string {
  const { title, showAnswers, gradingScale, customGradingScale, group, timer, hiddenFromLibrary, introTheme, content } = response
  const input = { title, showAnswers, gradingScale, customGradingScale, group, timer, hiddenFromLibrary, introTheme, content }
  const parsed = wordSearchInputSchema.safeParse(input)
  return editorSnapshot(parsed.success ? parsed.data : input)
}

export const useWordSearchEditorStore = defineStore('word-search-editor', () => {
  const activity = ref<WordSearchEditorDraft>(newWordSearchDraft())
  const layout = ref<WordSearchContent | null>(null)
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
    api: wordSearchApi,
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
      allowDiagonals: activity.value.allowDiagonals,
      words: activity.value.words.map((w) => w.trim()),
      layout: layoutSignature(layout.value),
    })
  }

  const savedSnapshot = ref(currentSnapshot())

  const isDirty = computed(() => currentSnapshot() !== savedSnapshot.value)
  const canAddWord = computed(() => activity.value.words.length < MAX_WORD_SEARCH_WORDS)
  const canRemoveWord = computed(() => activity.value.words.length > MIN_WORD_SEARCH_WORDS)

  const invalidWords = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'words' && index !== undefined && !Number.isNaN(Number(index))) {
        numbers.add(Number(index) + 1)
      }
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function recomputeLayout(force = false): void {
    const words = activity.value.words
    const allowDiagonals = activity.value.allowDiagonals
    const sig = wordsSignature(words, allowDiagonals)
    if (!force && layout.value !== null && sig === layoutWordsSig) return

    const parsedWords = wordSearchDraftWordsSchema.safeParse(words)
    if (!parsedWords.success) {
      layout.value = null
      unplacedIndexes.value = []
      layoutWordsSig = ''
      return
    }

    const generated = generateWordSearchLayout(parsedWords.data, { allowDiagonals }, seed.value)
    if (!generated.ok) {
      layout.value = null
      unplacedIndexes.value = generated.unplacedIndexes
      layoutWordsSig = ''
      return
    }

    layout.value = {
      width: generated.width,
      height: generated.height,
      allowDiagonals: generated.allowDiagonals,
      grid: generated.grid,
      words: generated.words,
    }
    unplacedIndexes.value = []
    layoutWordsSig = sig
  }

  function rebuildGrid(): void {
    const prevSig = layoutSignature(layout.value)
    const words = activity.value.words
    const allowDiagonals = activity.value.allowDiagonals
    const parsedWords = wordSearchDraftWordsSchema.safeParse(words)
    if (!parsedWords.success) {
      recomputeLayout(true)
      return
    }

    for (let step = 1; step <= MAX_REBUILD_SEED_TRIES; step++) {
      const nextSeed = seed.value + step
      const generated = generateWordSearchLayout(parsedWords.data, { allowDiagonals }, nextSeed)
      if (!generated.ok) continue
      const candidate: WordSearchContent = {
        width: generated.width,
        height: generated.height,
        allowDiagonals: generated.allowDiagonals,
        grid: generated.grid,
        words: generated.words,
      }
      if (layoutSignature(candidate) !== prevSig || step === MAX_REBUILD_SEED_TRIES) {
        seed.value = nextSeed
        layout.value = candidate
        unplacedIndexes.value = []
        layoutWordsSig = wordsSignature(words, allowDiagonals)
        return
      }
    }
  }

  function setAllowDiagonals(value: boolean): void {
    activity.value.allowDiagonals = value
    recomputeLayout(true)
  }

  function addWord(): void {
    if (!canAddWord.value) return
    activity.value.words.push('')
  }

  function removeWord(index: number): void {
    if (!canRemoveWord.value) return
    activity.value.words.splice(index, 1)
    fieldErrors.value = {}
    recomputeLayout(true)
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: WordSearchResponse): void {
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
      allowDiagonals: response.content.allowDiagonals,
      words: response.content.words.map((w) => w.word),
    }
    layout.value = JSON.parse(JSON.stringify(response.content)) as WordSearchContent
    unplacedIndexes.value = []
    layoutWordsSig = wordsSignature(activity.value.words, activity.value.allowDiagonals)
    id.value = response.id
    shareToken.value = response.shareToken
    savedSnapshot.value = currentSnapshot()
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => wordSearchApi.get(activityId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>): void {
    fieldErrors.value = markDuplicateWords(activity.value.words, errors)
    saveStatus.value = 'invalid'
  }

  function buildValidatedInput(): WordSearchInput | null {
    const wordsParsed = wordSearchDraftWordsSchema.safeParse(activity.value.words)
    if (!wordsParsed.success) {
      const mapped: Record<string, FieldError> = {}
      for (const issue of wordsParsed.error.issues) {
        const key = issue.path.length === 0 ? 'words' : `words.${issue.path.map(String).join('.')}`
        mapped[key] ??= { message: issue.message }
      }
      showFieldErrors(mapped)
      return null
    }

    recomputeLayout(false)
    if (layout.value === null) {
      showFieldErrors({ words: { message: UNPLACED_WORDS_MESSAGE } })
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
      content: layout.value,
    }

    const parsed = wordSearchInputSchema.safeParse(candidate)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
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
        ? await authorizedRequest((accessToken) => wordSearchApi.create(input, accessToken))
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

  function applyGeneratedDraft(draft: { title: string; words: string[] }): void {
    reset()
    activity.value = {
      ...newWordSearchDraft(),
      title: draft.title,
      words: draft.words.slice(0, MAX_WORD_SEARCH_WORDS),
    }
    recomputeLayout(true)
  }

  function applyInlineGenerated(payload: { title: string; words: string[] }): { added: number } {
    if (payload.words.length === 0) return { added: 0 }
    const isAllBlank = activity.value.words.every((w) => w.trim() === '')
    if (isAllBlank) {
      activity.value.words = payload.words.slice(0, MAX_WORD_SEARCH_WORDS)
      if (activity.value.title.trim() === '') activity.value.title = payload.title
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
      recomputeLayout(true)
      return { added: activity.value.words.length }
    }

    const seen = new Set(activity.value.words.map((w) => wordSearchKey(w)).filter(Boolean))
    const remaining = Math.max(0, MAX_WORD_SEARCH_WORDS - activity.value.words.length)
    const toAppend: string[] = []
    for (const word of payload.words) {
      if (toAppend.length >= remaining) break
      const key = wordSearchKey(word)
      if (key === '' || seen.has(key)) continue
      seen.add(key)
      toAppend.push(word)
    }
    if (toAppend.length > 0) {
      activity.value.words.push(...toAppend)
      fieldErrors.value = {}
      if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
      recomputeLayout(true)
    }
    return { added: toAppend.length }
  }

  function reset(): void {
    activity.value = newWordSearchDraft()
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
    setAllowDiagonals,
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
