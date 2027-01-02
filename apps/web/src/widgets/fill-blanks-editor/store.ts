import {
  DEFAULT_GROUP_SLUG,
  fillBlankKey,
  fillBlanksInputSchema,
  MAX_BLANK_WORD_LENGTH,
  type FillBlanksInput,
  type FillBlanksResponse,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { fillBlanksApi, newFillBlanks } from '@/entities/fill-blanks'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'
import { SYNTAX_ERROR_MESSAGES, type FieldError } from './fillBlanksErrors'
import {
  normalizeSegmentText,
  parseFillBlanksText,
  serializeFillBlanksText,
  unmarkBlankInText,
} from './fillBlanksParser'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'failed'

export type FillBlanksDraft = Omit<FillBlanksInput, 'segments' | 'blanks'> & { text: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_MESSAGE = 'Duplicate text'

function createDraft(): FillBlanksDraft {
  const base = newFillBlanks()
  return {
    title: base.title,
    showAnswers: base.showAnswers,
    gradingScale: base.gradingScale,
    customGradingScale: base.customGradingScale,
    group: base.group,
    timer: base.timer,
    hiddenFromLibrary: base.hiddenFromLibrary,
    introTheme: base.introTheme,
    text: '',
  }
}

function cloneInput(input: FillBlanksInput): FillBlanksInput {
  return JSON.parse(JSON.stringify(input)) as FillBlanksInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function markDuplicateBlanks(blanks: readonly string[], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const byKey = new Map<string, number[]>()
  blanks.forEach((blank, index) => {
    const key = fillBlankKey(blank)
    if (key === '') return
    byKey.set(key, [...(byKey.get(key) ?? []), index])
  })
  for (const indexes of byKey.values()) {
    if (indexes.length < 2) continue
    for (const index of indexes) {
      const partner = indexes.find((other) => other !== index) ?? index
      const path = `blanks.${index}`
      if (result[path] && result[path].message !== DUPLICATE_MESSAGE) continue
      result[path] = { message: DUPLICATE_MESSAGE, partner: partner + 1 }
    }
  }
  return result
}

function toInputCandidate(draft: FillBlanksDraft, segments: string[], blanks: string[]): FillBlanksInput {
  return {
    title: draft.title,
    showAnswers: draft.showAnswers,
    gradingScale: draft.gradingScale,
    customGradingScale: draft.customGradingScale,
    group: draft.group,
    timer: draft.timer,
    hiddenFromLibrary: draft.hiddenFromLibrary,
    introTheme: draft.introTheme,
    segments,
    blanks,
  }
}

function toDraft(response: FillBlanksResponse): FillBlanksDraft {
  return {
    title: response.title,
    showAnswers: response.showAnswers,
    gradingScale: response.gradingScale,
    customGradingScale: response.customGradingScale ? response.customGradingScale.map((step) => ({ ...step })) : null,
    group: response.group,
    timer: response.timer,
    hiddenFromLibrary: response.hiddenFromLibrary,
    introTheme: response.introTheme,
    text: serializeFillBlanksText(response.segments, response.blanks),
  }
}

function snapshotOf(draft: FillBlanksDraft): string {
  const parsedText = parseFillBlanksText(draft.text)
  if (parsedText.syntaxErrors.length === 0) {
    const parsed = fillBlanksInputSchema.safeParse(toInputCandidate(draft, parsedText.segments, parsedText.blanks))
    if (parsed.success) return editorSnapshot(parsed.data)
  }
  return editorSnapshot(draft)
}

export const useFillBlanksEditorStore = defineStore('fill-blanks-editor', () => {
  const fillBlanks = ref<FillBlanksDraft>(createDraft())
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)
  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: fillBlanksApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toDraft(response)) }),
  })
  const savedSnapshot = ref(snapshotOf(fillBlanks.value))

  const parsed = computed(() => parseFillBlanksText(fillBlanks.value.text))
  const segments = computed(() => parsed.value.segments)
  const blanks = computed(() => parsed.value.blanks)
  const spans = computed(() => parsed.value.spans)
  const syntaxErrors = computed(() => parsed.value.syntaxErrors)
  const blanksCount = computed(() => spans.value.length)
  const segmentsLength = computed(() =>
    segments.value.reduce((sum, segment) => sum + normalizeSegmentText(segment).length, 0),
  )

  const duplicateBlankIndexes = computed(() => {
    const counts = new Map<string, number>()
    for (const span of spans.value) {
      const key = fillBlankKey(span.word)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const duplicates = new Set<number>()
    spans.value.forEach((span, index) => {
      if ((counts.get(fillBlankKey(span.word)) ?? 0) > 1) duplicates.add(index)
    })
    return duplicates
  })

  const tooLongBlankIndexes = computed(() => {
    const tooLong = new Set<number>()
    spans.value.forEach((span, index) => {
      if (span.word.length > MAX_BLANK_WORD_LENGTH) tooLong.add(index)
    })
    return tooLong
  })

  const isDirty = computed(() => snapshotOf(fillBlanks.value) !== savedSnapshot.value)

  function clearContentErrors(): void {
    const next: Record<string, FieldError> = {}
    for (const [key, value] of Object.entries(fieldErrors.value)) {
      if (key === 'text' || key === 'blanks' || key === 'segments' || key.startsWith('blanks.') || key.startsWith('segments.')) {
        continue
      }
      next[key] = value
    }
    fieldErrors.value = next
    if (saveStatus.value === 'invalid' && Object.keys(next).length === 0) {
      saveStatus.value = 'idle'
    }
  }

  function unmarkBlank(index: number): void {
    const span = spans.value[index]
    if (!span) return
    fillBlanks.value.text = unmarkBlankInText(fillBlanks.value.text, span)
    clearContentErrors()
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function firstErrorIn(prefix: string): { key: string; error: FieldError } | undefined {
    const keys = Object.keys(fieldErrors.value)
      .filter((key) => key.startsWith(prefix))
      .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)))
    const firstKey = keys[0]
    if (firstKey === undefined) return undefined
    const error = fieldErrors.value[firstKey]
    return error === undefined ? undefined : { key: firstKey, error }
  }

  function apply(response: FillBlanksResponse): void {
    revision = response.updatedAt
    const draft = toDraft(response)
    fillBlanks.value = draft
    id.value = response.id
    shareToken.value = response.shareToken
    savedSnapshot.value = snapshotOf(draft)
    loadStatus.value = 'ready'
  }

  async function load(fillBlanksId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => fillBlanksApi.get(fillBlanksId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>, currentBlanks: readonly string[] = blanks.value): void {
    fieldErrors.value = markDuplicateBlanks(currentBlanks, errors)
    saveStatus.value = 'invalid'
  }

  function validate(): boolean {
    const parsedText = parseFillBlanksText(fillBlanks.value.text)
    const candidate = toInputCandidate(fillBlanks.value, parsedText.segments, parsedText.blanks)
    const schemaResult = fillBlanksInputSchema.safeParse(candidate)

    if (parsedText.syntaxErrors.length > 0 || !schemaResult.success) {
      const errors = schemaResult.success ? {} : issuesToFieldErrors(schemaResult.error.issues)
      if (parsedText.syntaxErrors.length > 0) {
        errors.text ??= { message: SYNTAX_ERROR_MESSAGES[parsedText.syntaxErrors[0]!.code] }
      }
      showFieldErrors(errors, parsedText.blanks)
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsedText = parseFillBlanksText(fillBlanks.value.text)
    const candidate = toInputCandidate(fillBlanks.value, parsedText.segments, parsedText.blanks)
    const schemaResult = fillBlanksInputSchema.safeParse(candidate)

    if (parsedText.syntaxErrors.length > 0 || !schemaResult.success) {
      const errors = schemaResult.success ? {} : issuesToFieldErrors(schemaResult.error.issues)
      if (parsedText.syntaxErrors.length > 0) {
        errors.text ??= { message: SYNTAX_ERROR_MESSAGES[parsedText.syntaxErrors[0]!.code] }
      }
      showFieldErrors(errors, parsedText.blanks)
      return false
    }

    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneInput(schemaResult.data)
    const { title: sentTitle, text: sentText } = fillBlanks.value
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => fillBlanksApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      // Пока шёл запрос, поле мог изменить ответ ИИ: такую правку не затираем, она остаётся несохранённой
      if (fillBlanks.value.title === sentTitle) fillBlanks.value.title = response.title
      if (fillBlanks.value.text === sentText) {
        fillBlanks.value.text = serializeFillBlanksText(response.segments, response.blanks)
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
    else if (error.status === BAD_REQUEST_STATUS && error.issues.length > 0) showFieldErrors(issuesToFieldErrors(error.issues))
    else saveStatus.value = 'failed'
  }

  function applyGeneratedDraft(draft: Omit<FillBlanksInput, 'group' | 'customGradingScale'>): void {
    reset()
    const cloned = cloneInput({ ...draft, customGradingScale: null, group: DEFAULT_GROUP_SLUG })
    fillBlanks.value = {
      title: cloned.title,
      showAnswers: cloned.showAnswers,
      gradingScale: cloned.gradingScale,
      customGradingScale: cloned.customGradingScale,
      group: DEFAULT_GROUP_SLUG,
      timer: cloned.timer,
      hiddenFromLibrary: cloned.hiddenFromLibrary,
      introTheme: cloned.introTheme,
      text: serializeFillBlanksText(cloned.segments, cloned.blanks),
    }
  }

  function applyInlineGenerated(payload: { title: string; segments: string[]; blanks: string[] }): void {
    fillBlanks.value.text = serializeFillBlanksText(payload.segments, payload.blanks)
    if (fillBlanks.value.title.trim() === '') fillBlanks.value.title = payload.title
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function reset(): void {
    fillBlanks.value = createDraft()
    id.value = null
    revision = undefined
    updater.forget()
    shareToken.value = null
    loadStatus.value = 'idle'
    saveStatus.value = 'idle'
    fieldErrors.value = {}
    handoverId.value = null
    epoch++
    savedSnapshot.value = snapshotOf(fillBlanks.value)
  }

  watch(() => useAuthStore().loginVersion, reset, { flush: 'sync' })

  return {
    fillBlanks,
    id,
    shareToken,
    loadStatus,
    saveStatus,
    fieldErrors,
    handoverId,
    segments,
    blanks,
    spans,
    syntaxErrors,
    blanksCount,
    segmentsLength,
    duplicateBlankIndexes,
    tooLongBlankIndexes,
    isDirty,
    unmarkBlank,
    errorOf,
    firstErrorIn,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
