import { UNKNOWN_IMAGE_REASON, puzzleInputSchema } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { newPuzzle, puzzleApi, type PuzzleInput, type PuzzleResponse } from '@/entities/puzzle'
import type { UploadedImage } from '@/entities/quiz'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'imageUnavailable' | 'failed'

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

function toPuzzleInput(response: PuzzleResponse): PuzzleInput {
  const { title, group, hiddenFromLibrary, timer, introTheme, content } = response
  return { title, group, hiddenFromLibrary, timer, introTheme, content, gradingScale: null, showAnswers: false }
}

function snapshotOf(activity: PuzzleInput): string {
  const parsed = puzzleInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

export const usePuzzleEditorStore = defineStore('puzzle-editor', () => {
  const activity = ref(newPuzzle())
  const revision = shallowRef<Pick<PuzzleResponse, 'id' | 'updatedAt' | 'shareToken'> | null>(null)
  const id = computed(() => revision.value?.id ?? null)
  const shareToken = computed(() => revision.value?.shareToken ?? null)
  const imageUrl = ref<string | null>(null)
  const sourceFile = shallowRef<File | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const handoverId = ref<string | null>(null)
  const fieldErrors = ref<Record<string, string>>({})
  const savedSnapshot = ref(editorSnapshot(activity.value))
  const isDirty = computed(() => editorSnapshot(activity.value) !== savedSnapshot.value)
  let epoch = 0
  const updater = createActivityUpdater({
    api: puzzleApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toPuzzleInput(response)) }),
  })

  function setImage(image: UploadedImage | null, source?: File): void {
    activity.value.content.imageId = image?.id ?? ''
    imageUrl.value = image?.url ?? null
    sourceFile.value = source ?? null
    delete fieldErrors.value['content.imageId']
    if (saveStatus.value === 'imageUnavailable') saveStatus.value = 'idle'
  }

  function apply(response: PuzzleResponse): void {
    const { id, updatedAt, shareToken } = response
    revision.value = { id, updatedAt, shareToken }
    activity.value = toPuzzleInput(response)
    imageUrl.value = response.imageUrl
    savedSnapshot.value = editorSnapshot(activity.value)
    loadStatus.value = 'ready'
  }

  async function load(activityId: string): Promise<void> {
    reset()
    loadStatus.value = 'loading'
    const startedEpoch = epoch
    try {
      const response = await authorizedRequest((token) => puzzleApi.get(activityId, token))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showIssues(issues: readonly { path: readonly PropertyKey[]; message: string }[]): void {
    saveStatus.value = 'invalid'
    fieldErrors.value = {}
    for (const issue of issues) {
      fieldErrors.value[issue.path.join('.')] ??= issue.message
    }
  }

  function handleSaveError(error: unknown): void {
    if (!(error instanceof ApiError)) {
      saveStatus.value = 'failed'
      return
    }
    if (isActivityRevisionConflict(error.status)) saveStatus.value = 'conflict'
    else if (error.status === CONFLICT_STATUS) saveStatus.value = 'limitReached'
    else if (error.status === BAD_REQUEST_STATUS && error.reason === UNKNOWN_IMAGE_REASON) saveStatus.value = 'imageUnavailable'
    else if (error.status === BAD_REQUEST_STATUS && error.issues.length) showIssues(error.issues)
    else saveStatus.value = 'failed'
  }

  async function save(settingsValid = true): Promise<boolean> {
    if (saveStatus.value === 'saving' || loadStatus.value === 'loading') return false
    const input = puzzleInputSchema.safeParse(activity.value)
    if (!input.success || !settingsValid) {
      showIssues(input.error?.issues ?? [])
      return false
    }

    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const current = revision.value
    try {
      const response = current === null
        ? await authorizedRequest((token) => puzzleApi.create(input.data, token))
        : await updater.update(current.id, input.data, current.updatedAt)
      if (startedEpoch !== epoch) return false
      apply(response)
      saveStatus.value = 'saved'
      return true
    } catch (error) {
      if (startedEpoch !== epoch) return false
      handleSaveError(error)
      return false
    }
  }

  function reset(): void {
    epoch++
    activity.value = newPuzzle()
    revision.value = null
    updater.forget()
    imageUrl.value = null
    sourceFile.value = null
    loadStatus.value = 'idle'
    saveStatus.value = 'idle'
    handoverId.value = null
    fieldErrors.value = {}
    savedSnapshot.value = editorSnapshot(activity.value)
  }

  watch(() => useAuthStore().loginVersion, reset, { flush: 'sync' })

  return {
    activity, id, shareToken, imageUrl, sourceFile, loadStatus, saveStatus, handoverId,
    fieldErrors, isDirty, setImage, load, save, reset,
  }
})
