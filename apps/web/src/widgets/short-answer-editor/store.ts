import {
  DEFAULT_GROUP_SLUG,
  MAX_SHORT_ANSWER_QUESTIONS,
  MAX_SHORT_ANSWER_VARIANTS,
  MIN_SHORT_ANSWER_QUESTIONS,
  UNKNOWN_IMAGE_REASON,
  shortAnswerInputSchema,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { UploadedImage } from '@/entities/quiz'
import {
  newShortAnswer,
  shortAnswerApi,
  type ShortAnswerInput,
  type ShortAnswerQuestion,
  type ShortAnswerResponse,
} from '@/entities/short-answer'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'imageUnavailable' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

function cloneShortAnswer(activity: ShortAnswerInput): ShortAnswerInput {
  return JSON.parse(JSON.stringify(activity)) as ShortAnswerInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function toShortAnswerInput(response: ShortAnswerResponse): ShortAnswerInput {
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
    questions: response.questions.map((question) => ({
      text: question.text,
      imageId: question.imageId,
      answers: [...question.answers],
    })),
  }
}

function snapshotOf(activity: ShortAnswerInput): string {
  const parsed = shortAnswerInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

function isBlankQuestion(question: ShortAnswerQuestion): boolean {
  return question.text.trim() === '' && question.imageId === null && question.answers.every((answer) => answer.trim() === '')
}

export const useShortAnswerEditorStore = defineStore('short-answer-editor', () => {
  const activity = ref<ShortAnswerInput>(newShortAnswer())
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
    api: shortAnswerApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toShortAnswerInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const canAddQuestion = computed(() => activity.value.questions.length < MAX_SHORT_ANSWER_QUESTIONS)
  const canRemoveQuestion = computed(() => activity.value.questions.length > MIN_SHORT_ANSWER_QUESTIONS)

  const invalidQuestions = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'questions' && index !== undefined) numbers.add(Number(index) + 1)
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function questionImageUrl(index: number): string | null {
    const imageId = activity.value.questions[index]?.imageId ?? null
    if (imageId === null) return null
    return imageUrls.value[imageId] ?? null
  }

  function questionImageSource(index: number): File | null {
    const imageId = activity.value.questions[index]?.imageId ?? null
    if (imageId === null) return null
    return sourceFiles.value[imageId] ?? null
  }

  function setQuestionImage(index: number, image: UploadedImage | null, source?: File): void {
    const question = activity.value.questions[index]
    if (question === undefined) return
    if (image === null) {
      question.imageId = null
      return
    }
    question.imageId = image.id
    imageUrls.value[image.id] = image.url
    if (source !== undefined) sourceFiles.value[image.id] = source
  }

  function addQuestion(): void {
    if (!canAddQuestion.value) return
    activity.value.questions.push({ text: '', imageId: null, answers: [''] })
  }

  function removeQuestion(index: number): void {
    if (!canRemoveQuestion.value) return
    activity.value.questions.splice(index, 1)
    fieldErrors.value = {}
  }

  function moveQuestion(fromIndex: number, toIndex: number): void {
    const questions = activity.value.questions
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= questions.length || toIndex >= questions.length) {
      return
    }
    const [moved] = questions.splice(fromIndex, 1)
    if (moved === undefined) return
    questions.splice(toIndex, 0, moved)
    fieldErrors.value = {}
  }

  function addSynonym(questionIndex: number): void {
    const question = activity.value.questions[questionIndex]
    if (question === undefined || question.answers.length >= MAX_SHORT_ANSWER_VARIANTS) return
    question.answers.push('')
  }

  function removeSynonym(questionIndex: number): void {
    const question = activity.value.questions[questionIndex]
    if (question === undefined || question.answers.length <= 1) return
    question.answers.splice(1)
    const key = `questions.${questionIndex}.answers.1`
    fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([entryKey]) => entryKey !== key))
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: ShortAnswerResponse): void {
    revision = response.updatedAt
    const input = toShortAnswerInput(response)
    activity.value = input
    id.value = response.id
    shareToken.value = response.shareToken
    const urls: Record<string, string> = {}
    for (const question of response.questions) {
      if (question.imageId !== null && question.imageUrl !== null) {
        urls[question.imageId] = question.imageUrl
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
      const response = await authorizedRequest((accessToken) => shortAnswerApi.get(activityId, accessToken))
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
    const parsed = shortAnswerInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = shortAnswerInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneShortAnswer(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => shortAnswerApi.create(input, accessToken))
        : await updater.update(currentId, input, revision)
      if (startedEpoch !== epoch) return false
      revision = response.updatedAt
      id.value = response.id
      shareToken.value = response.shareToken
      for (const question of response.questions) {
        if (question.imageId !== null && question.imageUrl !== null) {
          imageUrls.value[question.imageId] = question.imageUrl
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

  function applyGeneratedDraft(draft: Omit<ShortAnswerInput, 'group' | 'customGradingScale' | 'shuffleQuestions'>): void {
    reset()
    activity.value = cloneShortAnswer({
      ...draft,
      shuffleQuestions: false,
      customGradingScale: null,
      group: DEFAULT_GROUP_SLUG,
    })
  }

  function applyInlineGenerated(payload: { title: string; questions: ShortAnswerQuestion[] }): void {
    if (payload.questions.length === 0) return
    const existing = activity.value.questions.filter((question) => !isBlankQuestion(question))
    const merged = [
      ...existing,
      ...payload.questions.map((question) => ({
        text: question.text,
        imageId: null,
        answers: [...question.answers],
      })),
    ].slice(0, MAX_SHORT_ANSWER_QUESTIONS)
    activity.value.questions = merged
    if (activity.value.title.trim() === '') activity.value.title = payload.title
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
  }

  function reset(): void {
    activity.value = newShortAnswer()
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
    canAddQuestion,
    canRemoveQuestion,
    invalidQuestions,
    questionImageUrl,
    questionImageSource,
    setQuestionImage,
    addQuestion,
    removeQuestion,
    moveQuestion,
    addSynonym,
    removeSynonym,
    errorOf,
    load,
    validate,
    save,
    applyGeneratedDraft,
    applyInlineGenerated,
    reset,
  }
})
