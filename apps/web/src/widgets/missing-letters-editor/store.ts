import {
  extractGapAnswers,
  normalizeMissingLettersAnswer,
  remapGapsOnTextEdit,
  suggestDistractors,
} from '@nataskium/shared/missing-letters'
import {
  DEFAULT_GROUP_SLUG,
  MAX_MISSING_LETTERS_DISTRACTORS,
  MAX_MISSING_LETTERS_TEXT_GAPS,
  MAX_MISSING_LETTERS_TOTAL_GAPS,
  MAX_MISSING_LETTERS_WORDS,
  MIN_MISSING_LETTERS_WORDS,
  UNKNOWN_IMAGE_REASON,
  countMissingLettersGaps,
  missingLettersInputSchema,
  type MissingLettersAnswerMode,
  type MissingLettersContent,
  type MissingLettersFormat,
  type MissingLettersGap,
  type MissingLettersInput,
  type MissingLettersResponse,
  type MissingLettersWordItem,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import {
  missingLettersApi,
  newMissingLetters,
  newMissingLettersWord,
} from '@/entities/missing-letters'
import type { UploadedImage } from '@/entities/quiz'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'imageUnavailable' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DEFAULT_DISTRACTOR_COUNT = 2

function cloneInput(activity: MissingLettersInput): MissingLettersInput {
  return JSON.parse(JSON.stringify(activity)) as MissingLettersInput
}

function issuesToFieldErrors(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function toInput(response: MissingLettersResponse): MissingLettersInput {
  const content: MissingLettersContent =
    response.content.format === 'words'
      ? {
          format: 'words',
          answerMode: response.content.answerMode,
          items: response.content.items.map((item) => ({
            word: item.word,
            hint: item.hint,
            imageId: item.imageId,
            gaps: item.gaps.map((gap) => ({ ...gap, distractors: [...gap.distractors] })),
          })),
        }
      : {
          format: 'text',
          answerMode: response.content.answerMode,
          text: response.content.text,
          gaps: response.content.gaps.map((gap) => ({ ...gap, distractors: [...gap.distractors] })),
        }

  return {
    title: response.title,
    showAnswers: response.showAnswers,
    shuffleQuestions: content.format === 'words' ? Boolean(response.shuffleQuestions) : false,
    gradingScale: response.gradingScale,
    customGradingScale: response.customGradingScale
      ? response.customGradingScale.map((step) => ({ ...step }))
      : null,
    group: response.group,
    timer: response.timer,
    hiddenFromLibrary: response.hiddenFromLibrary,
    introTheme: response.introTheme,
    content,
  }
}

function snapshotOf(activity: MissingLettersInput): string {
  const parsed = missingLettersInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

function isBlankWord(item: MissingLettersWordItem): boolean {
  return item.word.trim() === '' && item.hint.trim() === '' && item.imageId === null && item.gaps.length === 0
}

function ensureChoicesDistractors(text: string, gaps: MissingLettersGap[]): MissingLettersGap[] {
  const answers = extractGapAnswers(text, gaps)
  return gaps.map((gap, index) => {
    const target = answers[index] ?? ''
    const existing = gap.distractors.filter((item) => item.trim().length > 0)
    if (existing.length > 0) return { ...gap, distractors: existing }
    return { ...gap, distractors: suggestDistractors(target, DEFAULT_DISTRACTOR_COUNT) }
  })
}

function stripDistractors(gaps: MissingLettersGap[]): MissingLettersGap[] {
  return gaps.map((gap) => ({ start: gap.start, end: gap.end, distractors: [] }))
}

export const useMissingLettersEditorStore = defineStore('missing-letters-editor', () => {
  const activity = ref<MissingLettersInput>(newMissingLetters())
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)
  const imageUrls = ref<Record<string, string>>({})
  const sourceFiles = ref<Record<string, File>>({})

  // Сохраняем черновики обоих форматов и дистракторов при переключении, чтобы учитель не терял ввод
  let wordsDraft: MissingLettersWordItem[] | null = null
  let textDraft: { text: string; gaps: MissingLettersGap[] } | null = null
  let savedDistractors = new Map<string, string[]>()
  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: missingLettersApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const format = computed<MissingLettersFormat>(() => activity.value.content.format)
  const answerMode = computed<MissingLettersAnswerMode>(() => activity.value.content.answerMode)
  const totalGaps = computed(() => countMissingLettersGaps(activity.value.content))

  const canAddWord = computed(
    () => activity.value.content.format === 'words' && activity.value.content.items.length < MAX_MISSING_LETTERS_WORDS,
  )
  const canRemoveWord = computed(
    () => activity.value.content.format === 'words' && activity.value.content.items.length > MIN_MISSING_LETTERS_WORDS,
  )

  const invalidWords = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const parts = key.split('.')
      if (parts[0] === 'content' && parts[1] === 'items' && parts[2] !== undefined) {
        const idx = Number(parts[2])
        if (Number.isInteger(idx)) numbers.add(idx + 1)
      }
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function distractorKey(scope: 'text' | number, gap: { start: number; end: number }, answer: string): string {
    return `${scope}:${gap.start}:${gap.end}:${normalizeMissingLettersAnswer(answer)}`
  }

  function stashDistractors(content: MissingLettersContent): void {
    if (content.format === 'words') {
      content.items.forEach((item, index) => {
        const answers = extractGapAnswers(item.word, item.gaps)
        item.gaps.forEach((gap, gapIndex) => {
          if (gap.distractors.length > 0) {
            savedDistractors.set(distractorKey(index, gap, answers[gapIndex] ?? ''), [...gap.distractors])
          }
        })
      })
    } else {
      const answers = extractGapAnswers(content.text, content.gaps)
      content.gaps.forEach((gap, gapIndex) => {
        if (gap.distractors.length > 0) {
          savedDistractors.set(distractorKey('text', gap, answers[gapIndex] ?? ''), [...gap.distractors])
        }
      })
    }
  }

  function restoreOrSuggestDistractors(
    scope: 'text' | number,
    text: string,
    gaps: MissingLettersGap[],
  ): MissingLettersGap[] {
    const answers = extractGapAnswers(text, gaps)
    return gaps.map((gap, index) => {
      const target = answers[index] ?? ''
      const targetKey = normalizeMissingLettersAnswer(target)
      const stashed = savedDistractors
        .get(distractorKey(scope, gap, target))
        ?.filter((item) => normalizeMissingLettersAnswer(item) !== targetKey)
      if (stashed && stashed.length > 0) return { ...gap, distractors: [...stashed] }
      const kept = gap.distractors.filter((item) => normalizeMissingLettersAnswer(item) !== targetKey)
      if (kept.length > 0) return { ...gap, distractors: kept }
      return { ...gap, distractors: suggestDistractors(target, DEFAULT_DISTRACTOR_COUNT) }
    })
  }

  function setFormat(next: MissingLettersFormat): void {
    const current = activity.value.content
    if (current.format === next) return
    const mode = current.answerMode

    if (current.format === 'words') {
      wordsDraft = JSON.parse(JSON.stringify(current.items)) as MissingLettersWordItem[]
      const restored = textDraft
        ? {
            text: textDraft.text,
            gaps:
              mode === 'choices'
                ? ensureChoicesDistractors(textDraft.text, textDraft.gaps)
                : stripDistractors(textDraft.gaps),
          }
        : { text: '', gaps: [] }
      activity.value.content = { format: 'text', answerMode: mode, ...restored }
      activity.value.shuffleQuestions = false
    } else {
      textDraft = {
        text: current.text,
        gaps: JSON.parse(JSON.stringify(current.gaps)) as MissingLettersGap[],
      }
      const restoredItems: MissingLettersWordItem[] = wordsDraft
        ? wordsDraft.map((item) => ({
            ...item,
            gaps:
              mode === 'choices'
                ? ensureChoicesDistractors(item.word, item.gaps)
                : stripDistractors(item.gaps),
          }))
        : [newMissingLettersWord(), newMissingLettersWord()]
      activity.value.content = { format: 'words', answerMode: mode, items: restoredItems }
    }

    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function setAnswerMode(next: MissingLettersAnswerMode): void {
    const current = activity.value.content
    if (current.answerMode === next) return

    if (next === 'keyboard') {
      stashDistractors(current)
      if (current.format === 'words') {
        current.items.forEach((item) => {
          item.gaps = stripDistractors(item.gaps)
        })
      } else {
        current.gaps = stripDistractors(current.gaps)
      }
    } else if (current.format === 'words') {
      current.items.forEach((item, index) => {
        item.gaps = restoreOrSuggestDistractors(index, item.word, item.gaps)
      })
    } else {
      current.gaps = restoreOrSuggestDistractors('text', current.text, current.gaps)
    }

    current.answerMode = next
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function wordImageUrl(index: number): string | null {
    if (activity.value.content.format !== 'words') return null
    const imageId = activity.value.content.items[index]?.imageId ?? null
    return imageId === null ? null : (imageUrls.value[imageId] ?? null)
  }

  function wordImageSource(index: number): File | null {
    if (activity.value.content.format !== 'words') return null
    const imageId = activity.value.content.items[index]?.imageId ?? null
    return imageId === null ? null : (sourceFiles.value[imageId] ?? null)
  }

  function setWordImage(index: number, image: UploadedImage | null, source?: File): void {
    if (activity.value.content.format !== 'words') return
    const item = activity.value.content.items[index]
    if (item === undefined) return
    if (image === null) {
      item.imageId = null
      return
    }
    item.imageId = image.id
    imageUrls.value[image.id] = image.url
    if (source !== undefined) sourceFiles.value[image.id] = source
  }

  function addWord(): void {
    if (!canAddWord.value || activity.value.content.format !== 'words') return
    activity.value.content.items.push(newMissingLettersWord())
  }

  function removeWord(index: number): void {
    if (!canRemoveWord.value || activity.value.content.format !== 'words') return
    activity.value.content.items.splice(index, 1)
    fieldErrors.value = {}
  }

  function moveWord(fromIndex: number, toIndex: number): void {
    if (activity.value.content.format !== 'words') return
    const items = activity.value.content.items
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
      return
    }
    const [moved] = items.splice(fromIndex, 1)
    if (moved === undefined) return
    items.splice(toIndex, 0, moved)
    fieldErrors.value = {}
  }

  function setWordText(index: number, nextWord: string): void {
    if (activity.value.content.format !== 'words') return
    const item = activity.value.content.items[index]
    if (item === undefined) return
    const remapped = remapGapsOnTextEdit(item.word, nextWord, item.gaps)
    item.word = nextWord
    item.gaps =
      activity.value.content.answerMode === 'choices'
        ? ensureChoicesDistractors(nextWord, remapped)
        : stripDistractors(remapped)
  }

  function setWordGaps(index: number, nextGaps: MissingLettersGap[]): void {
    if (activity.value.content.format !== 'words') return
    const item = activity.value.content.items[index]
    if (item === undefined) return
    item.gaps =
      activity.value.content.answerMode === 'choices'
        ? ensureChoicesDistractors(item.word, nextGaps)
        : stripDistractors(nextGaps)
  }

  function setTextBody(nextText: string): void {
    if (activity.value.content.format !== 'text') return
    const remapped = remapGapsOnTextEdit(activity.value.content.text, nextText, activity.value.content.gaps)
    activity.value.content.text = nextText
    activity.value.content.gaps =
      activity.value.content.answerMode === 'choices'
        ? ensureChoicesDistractors(nextText, remapped)
        : stripDistractors(remapped)
  }

  function setTextGaps(nextGaps: MissingLettersGap[]): void {
    if (activity.value.content.format !== 'text') return
    activity.value.content.gaps =
      activity.value.content.answerMode === 'choices'
        ? ensureChoicesDistractors(activity.value.content.text, nextGaps)
        : stripDistractors(nextGaps)
  }

  function getGapTarget(target: 'text' | number): { text: string; gaps: MissingLettersGap[] } | null {
    if (target === 'text') {
      if (activity.value.content.format !== 'text') return null
      return { text: activity.value.content.text, gaps: activity.value.content.gaps }
    }
    if (activity.value.content.format !== 'words') return null
    const item = activity.value.content.items[target]
    return item ? { text: item.word, gaps: item.gaps } : null
  }

  function setGapDistractor(target: 'text' | number, gapIndex: number, distractorIndex: number, value: string): void {
    const resolved = getGapTarget(target)
    const gap = resolved?.gaps[gapIndex]
    if (!gap || distractorIndex < 0 || distractorIndex >= gap.distractors.length) return
    gap.distractors[distractorIndex] = value
  }

  function addGapDistractor(target: 'text' | number, gapIndex: number): void {
    const resolved = getGapTarget(target)
    const gap = resolved?.gaps[gapIndex]
    if (!gap || gap.distractors.length >= MAX_MISSING_LETTERS_DISTRACTORS) return
    gap.distractors.push('')
  }

  function removeGapDistractor(target: 'text' | number, gapIndex: number, distractorIndex: number): void {
    const resolved = getGapTarget(target)
    const gap = resolved?.gaps[gapIndex]
    if (!gap || gap.distractors.length <= 1) return
    gap.distractors.splice(distractorIndex, 1)
    fieldErrors.value = {}
  }

  function autoFillDistractors(target: 'text' | number, gapIndex: number): void {
    const resolved = getGapTarget(target)
    const gap = resolved?.gaps[gapIndex]
    if (!resolved || !gap) return
    const answer = extractGapAnswers(resolved.text, [gap])[0] ?? ''
    gap.distractors = suggestDistractors(answer, DEFAULT_DISTRACTOR_COUNT)
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: MissingLettersResponse): void {
    revision = response.updatedAt
    const input = toInput(response)
    activity.value = input
    id.value = response.id
    shareToken.value = response.shareToken
    const urls: Record<string, string> = {}
    if (response.content.format === 'words') {
      for (const item of response.content.items) {
        if (item.imageId !== null && item.imageUrl !== null) {
          urls[item.imageId] = item.imageUrl
        }
      }
    }
    imageUrls.value = urls
    sourceFiles.value = {}
    wordsDraft = null
    textDraft = null
    savedDistractors = new Map()
    savedSnapshot.value = snapshotOf(input)
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((accessToken) => missingLettersApi.get(activityId, accessToken))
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
    const parsed = missingLettersInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = missingLettersInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneInput(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => missingLettersApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      // Пока шёл запрос, ИИ мог добавить слова или текст: их не затираем, они остаются несохранёнными
      if (snapshotOf(activity.value) === editorSnapshot(input)) activity.value = cloneInput(input)
      if (response.content.format === 'words') {
        for (const item of response.content.items) {
          if (item.imageId !== null && item.imageUrl !== null) {
            imageUrls.value[item.imageId] = item.imageUrl
          }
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
    else if (error.status === BAD_REQUEST_STATUS && error.reason === UNKNOWN_IMAGE_REASON) {
      saveStatus.value = 'imageUnavailable'
    } else if (error.status === BAD_REQUEST_STATUS && error.issues.length > 0) {
      showFieldErrors(issuesToFieldErrors(error.issues))
    } else {
      saveStatus.value = 'failed'
    }
  }

  function applyGeneratedDraft(
    draft: Omit<MissingLettersInput, 'group' | 'customGradingScale' | 'shuffleQuestions'>,
  ): void {
    reset()
    activity.value = cloneInput({
      ...draft,
      shuffleQuestions: false,
      customGradingScale: null,
      group: DEFAULT_GROUP_SLUG,
    })
  }

  function applyInlineGenerated(payload: { title: string; content: MissingLettersContent }): void {
    // Учитель мог сменить формат, пока ИИ отвечал: переключение сохранит черновик другого формата
    setFormat(payload.content.format)
    const mode = activity.value.content.answerMode
    if (payload.content.format === 'words') {
      if (activity.value.content.format !== 'words') return
      const incoming = payload.content.items.map((item) => ({
        word: item.word,
        hint: item.hint,
        imageId: null,
        gaps:
          mode === 'choices'
            ? ensureChoicesDistractors(item.word, item.gaps)
            : stripDistractors(item.gaps),
      }))
      const existing = activity.value.content.items.filter((item) => !isBlankWord(item))
      const merged: MissingLettersWordItem[] = [...existing]
      let gapTotal = merged.reduce((sum, item) => sum + item.gaps.length, 0)
      for (const item of incoming) {
        if (merged.length >= MAX_MISSING_LETTERS_WORDS) break
        if (gapTotal + item.gaps.length > MAX_MISSING_LETTERS_TOTAL_GAPS) break
        merged.push(item)
        gapTotal += item.gaps.length
      }
      activity.value.content.items = merged
    } else {
      const gaps = payload.content.gaps.slice(0, MAX_MISSING_LETTERS_TEXT_GAPS)
      activity.value.content = {
        format: 'text',
        answerMode: mode,
        text: payload.content.text,
        gaps: mode === 'choices' ? ensureChoicesDistractors(payload.content.text, gaps) : stripDistractors(gaps),
      }
      activity.value.shuffleQuestions = false
    }

    if (activity.value.title.trim() === '') activity.value.title = payload.title
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function reset(): void {
    activity.value = newMissingLetters()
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
    wordsDraft = null
    textDraft = null
    savedDistractors = new Map()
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
    format,
    answerMode,
    totalGaps,
    canAddWord,
    canRemoveWord,
    invalidWords,
    setFormat,
    setAnswerMode,
    wordImageUrl,
    wordImageSource,
    setWordImage,
    addWord,
    removeWord,
    moveWord,
    setWordText,
    setWordGaps,
    setTextBody,
    setTextGaps,
    setGapDistractor,
    addGapDistractor,
    removeGapDistractor,
    autoFillDistractors,
    errorOf,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
