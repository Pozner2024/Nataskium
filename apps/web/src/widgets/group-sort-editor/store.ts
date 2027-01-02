import {
  DEFAULT_GROUP_SLUG,
  MAX_GROUP_SORT_GROUPS,
  MAX_GROUP_SORT_ITEMS_PER_GROUP,
  MAX_GROUP_SORT_TOTAL_ITEMS,
  MIN_GROUP_SORT_GROUPS,
  MIN_GROUP_SORT_ITEMS_PER_GROUP,
  groupSortInputSchema,
  groupSortKey,
} from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { groupSortApi, newGroupSort, type GroupSortInput, type GroupSortResponse } from '@/entities/group-sort'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, createActivityUpdater, editorSnapshot, isActivityRevisionConflict } from '@/shared'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'notFound' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'invalid' | 'limitReached' | 'conflict' | 'failed'
export type FieldError = { message: string }

const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const DUPLICATE_GROUP_MESSAGE = 'Duplicate group name'
const DUPLICATE_ITEM_MESSAGE = 'Duplicate item text'

function cloneGroupSort(activity: GroupSortInput): GroupSortInput {
  return JSON.parse(JSON.stringify(activity)) as GroupSortInput
}

function issuesToFieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, FieldError> {
  const errors: Record<string, FieldError> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= { message: issue.message }
  }
  return errors
}

function markDuplicates(groups: GroupSortInput['groups'], errors: Record<string, FieldError>): Record<string, FieldError> {
  const result = { ...errors }
  const groupNames = new Map<string, number[]>()
  const itemPaths = new Map<string, string[]>()

  groups.forEach((group, groupIndex) => {
    const nameKey = groupSortKey(group.name)
    if (nameKey !== '') {
      groupNames.set(nameKey, [...(groupNames.get(nameKey) ?? []), groupIndex])
    }
    group.items.forEach((item, itemIndex) => {
      const itemKey = groupSortKey(item)
      if (itemKey !== '') {
        const path = `groups.${groupIndex}.items.${itemIndex}`
        itemPaths.set(itemKey, [...(itemPaths.get(itemKey) ?? []), path])
      }
    })
  })

  for (const indexes of groupNames.values()) {
    if (indexes.length < 2) continue
    for (const index of indexes) {
      const path = `groups.${index}.name`
      if (result[path] && result[path].message !== DUPLICATE_GROUP_MESSAGE) continue
      result[path] = { message: DUPLICATE_GROUP_MESSAGE }
    }
  }

  for (const paths of itemPaths.values()) {
    if (paths.length < 2) continue
    for (const path of paths) {
      if (result[path] && result[path].message !== DUPLICATE_ITEM_MESSAGE) continue
      result[path] = { message: DUPLICATE_ITEM_MESSAGE }
    }
  }

  return result
}

function toGroupSortInput(response: GroupSortResponse): GroupSortInput {
  return {
    title: response.title,
    showAnswers: response.showAnswers,
    gradingScale: response.gradingScale,
    customGradingScale: response.customGradingScale ? response.customGradingScale.map((step) => ({ ...step })) : null,
    group: response.group,
    timer: response.timer,
    hiddenFromLibrary: response.hiddenFromLibrary,
    introTheme: response.introTheme,
    groups: response.groups.map((group) => ({ name: group.name, items: [...group.items] })),
  }
}

function snapshotOf(activity: GroupSortInput): string {
  const parsed = groupSortInputSchema.safeParse(activity)
  return editorSnapshot(parsed.success ? parsed.data : activity)
}

export const useGroupSortEditorStore = defineStore('group-sort-editor', () => {
  const activity = ref<GroupSortInput>(newGroupSort())
  const id = ref<string | null>(null)
  const shareToken = ref<string | null>(null)
  const loadStatus = ref<LoadStatus>('idle')
  const saveStatus = ref<SaveStatus>('idle')
  const fieldErrors = ref<Record<string, FieldError>>({})
  const handoverId = ref<string | null>(null)
  let epoch = 0
  let revision: string | undefined
  const updater = createActivityUpdater({
    api: groupSortApi,
    request: authorizedRequest,
    readSaved: (response) => ({ revision: response.updatedAt, snapshot: snapshotOf(toGroupSortInput(response)) }),
  })
  const savedSnapshot = ref(editorSnapshot(activity.value))

  const isDirty = computed(() => snapshotOf(activity.value) !== savedSnapshot.value)
  const totalItems = computed(() => activity.value.groups.reduce((sum, group) => sum + group.items.length, 0))
  const canAddGroup = computed(
    () => activity.value.groups.length < MAX_GROUP_SORT_GROUPS && totalItems.value < MAX_GROUP_SORT_TOTAL_ITEMS,
  )
  const canRemoveGroup = computed(() => activity.value.groups.length > MIN_GROUP_SORT_GROUPS)

  const invalidGroups = computed(() => {
    const numbers = new Set<number>()
    for (const key of Object.keys(fieldErrors.value)) {
      const [scope, index] = key.split('.')
      if (scope === 'groups' && index !== undefined) numbers.add(Number(index) + 1)
    }
    return [...numbers].sort((a, b) => a - b)
  })

  function canAddItem(groupIndex: number): boolean {
    const group = activity.value.groups[groupIndex]
    if (group === undefined) return false
    return group.items.length < MAX_GROUP_SORT_ITEMS_PER_GROUP && totalItems.value < MAX_GROUP_SORT_TOTAL_ITEMS
  }

  function canRemoveItem(groupIndex: number): boolean {
    const group = activity.value.groups[groupIndex]
    if (group === undefined) return false
    return group.items.length > MIN_GROUP_SORT_ITEMS_PER_GROUP
  }

  function addGroup(): void {
    if (!canAddGroup.value) return
    activity.value.groups.push({ name: '', items: [''] })
  }

  function removeGroup(groupIndex: number): void {
    if (!canRemoveGroup.value) return
    activity.value.groups.splice(groupIndex, 1)
    fieldErrors.value = {}
  }

  function addItem(groupIndex: number): void {
    if (!canAddItem(groupIndex)) return
    activity.value.groups[groupIndex]?.items.push('')
  }

  function removeItem(groupIndex: number, itemIndex: number): void {
    if (!canRemoveItem(groupIndex)) return
    activity.value.groups[groupIndex]?.items.splice(itemIndex, 1)
    fieldErrors.value = {}
  }

  function errorOf(path: string): FieldError | undefined {
    return fieldErrors.value[path]
  }

  function apply(response: GroupSortResponse): void {
    revision = response.updatedAt
    const input = toGroupSortInput(response)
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
      const response = await authorizedRequest((accessToken) => groupSortApi.get(activityId, accessToken))
      if (startedEpoch !== epoch) return
      apply(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      loadStatus.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'error'
    }
  }

  function showFieldErrors(errors: Record<string, FieldError>): void {
    fieldErrors.value = markDuplicates(activity.value.groups, errors)
    saveStatus.value = 'invalid'
  }

  function validate(): boolean {
    const parsed = groupSortInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    return true
  }

  async function save(): Promise<boolean> {
    if (saveStatus.value === 'saving') return false
    const parsed = groupSortInputSchema.safeParse(activity.value)
    if (!parsed.success) {
      showFieldErrors(issuesToFieldErrors(parsed.error.issues))
      return false
    }
    fieldErrors.value = {}
    saveStatus.value = 'saving'
    const startedEpoch = epoch
    const input = cloneGroupSort(parsed.data)
    try {
      const currentId = id.value
      const response = currentId === null
        ? await authorizedRequest((accessToken) => groupSortApi.create(input, accessToken))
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

  function applyGeneratedDraft(draft: Omit<GroupSortInput, 'group' | 'customGradingScale'>): void {
    reset()
    activity.value = cloneGroupSort({ ...draft, customGradingScale: null, group: DEFAULT_GROUP_SLUG })
  }

  function applyInlineGenerated(payload: { title: string; groups: GroupSortInput['groups'] }): { added: number } {
    if (payload.groups.length === 0) return { added: 0 }
    activity.value.groups = payload.groups.map((group) => ({ name: group.name, items: [...group.items] }))
    if (activity.value.title.trim() === '') activity.value.title = payload.title
    fieldErrors.value = {}
    if (saveStatus.value === 'invalid') saveStatus.value = 'idle'
    return { added: payload.groups.reduce((sum, group) => sum + group.items.length, 0) }
  }

  function reset(): void {
    activity.value = newGroupSort()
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
    totalItems,
    canAddGroup,
    canRemoveGroup,
    invalidGroups,
    canAddItem,
    canRemoveItem,
    addGroup,
    removeGroup,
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
