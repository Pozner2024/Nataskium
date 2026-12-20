<template>
  <div class="group-sort-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.groupSortEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="group-sort-editor__problem">
      <p role="alert">{{ t('teacher.groupSortEditor.notFound') }}</p>
      <NuxtLink class="group-sort-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.groupSortEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="group-sort-editor__problem">
      <p role="alert">{{ t('teacher.groupSortEditor.loadError') }}</p>
      <button class="group-sort-editor__soft-button" type="button" @click="start">
        {{ t('teacher.groupSortEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="group-sort-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="groupsort" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="group-sort-editor__saved">
              <p class="group-sort-editor__saved-title">{{ t('teacher.groupSortEditor.saved') }}</p>
              <p class="group-sort-editor__saved-hint">{{ t('teacher.groupSortEditor.savedHint') }}</p>
              <div class="group-sort-editor__saved-actions">
                <button class="group-sort-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="group-sort-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="group-sort-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.groupSortEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="group-sort-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="group-sort-editor__meta-field">
            <label class="group-sort-editor__label" for="group-sort-title">{{ t('teacher.groupSortEditor.titleLabel') }}</label>
            <input
              id="group-sort-title"
              v-model="store.activity.title"
              class="group-sort-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.groupSortEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'group-sort-title-error' : undefined"
            >
            <p v-if="titleError" id="group-sort-title-error" class="group-sort-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="group-sort-editor__meta-field">
            <GroupSelect
              class="group-sort-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="group-sort-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <div class="group-sort-editor__section-head">
            <h2 id="group-sort-groups-heading" class="group-sort-editor__section-title">
              {{ t('teacher.groupSortEditor.groupsHeading') }}
            </h2>
            <p class="group-sort-editor__counter">
              {{ t('teacher.groupSortEditor.itemsCount', { count: store.totalItems, max: MAX_GROUP_SORT_TOTAL_ITEMS }) }}
            </p>
          </div>
          <p class="group-sort-editor__hint">{{ t('teacher.groupSortEditor.groupsHint') }}</p>

          <ol class="group-sort-editor__groups" aria-labelledby="group-sort-groups-heading">
            <li v-for="(group, groupIndex) in store.activity.groups" :key="groupKey(groupIndex)" class="group-sort-editor__card">
              <div class="group-sort-editor__card-head">
                <span class="group-sort-editor__card-number">
                  {{ t('teacher.groupSortEditor.groupLabel', { n: groupIndex + 1 }) }}
                </span>
                <button
                  class="group-sort-editor__remove-group"
                  type="button"
                  :disabled="!store.canRemoveGroup || isSaving"
                  @click="store.removeGroup(groupIndex)"
                >
                  {{ t('teacher.groupSortEditor.removeGroup') }}
                </button>
              </div>

              <label class="group-sort-editor__sub-label" :for="`gs-group-${groupIndex}-name`">
                {{ t('teacher.groupSortEditor.groupNameLabel') }}
              </label>
              <input
                :id="`gs-group-${groupIndex}-name`"
                v-model="group.name"
                class="group-sort-editor__input group-sort-editor__input--name"
                type="text"
                :maxlength="GROUP_SORT_GROUP_NAME_MAX_LENGTH"
                :placeholder="t('teacher.groupSortEditor.groupNamePlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`groups.${groupIndex}.name`) !== undefined"
                :aria-describedby="fieldError(`groups.${groupIndex}.name`) ? `gs-group-${groupIndex}-name-error` : undefined"
              >
              <p
                v-if="fieldError(`groups.${groupIndex}.name`)"
                :id="`gs-group-${groupIndex}-name-error`"
                class="group-sort-editor__field-error"
                role="alert"
              >
                {{ fieldError(`groups.${groupIndex}.name`) }}
              </p>

              <p class="group-sort-editor__sub-label group-sort-editor__sub-label--items">
                {{ t('teacher.groupSortEditor.itemsLabel') }}
              </p>

              <ul class="group-sort-editor__items">
                <li v-for="(_, itemIndex) in group.items" :key="itemIndex" class="group-sort-editor__item-row">
                  <div class="group-sort-editor__item-line">
                    <input
                      :id="`gs-group-${groupIndex}-item-${itemIndex}`"
                      v-model="group.items[itemIndex]"
                      class="group-sort-editor__input"
                      type="text"
                      :maxlength="GROUP_SORT_ITEM_TEXT_MAX_LENGTH"
                      :placeholder="t('teacher.groupSortEditor.itemPlaceholder', { n: itemIndex + 1 })"
                      :aria-label="t('teacher.groupSortEditor.itemAriaLabel', { group: groupIndex + 1, n: itemIndex + 1 })"
                      :disabled="isSaving"
                      :aria-invalid="fieldError(`groups.${groupIndex}.items.${itemIndex}`) !== undefined"
                      :aria-describedby="fieldError(`groups.${groupIndex}.items.${itemIndex}`) ? `gs-group-${groupIndex}-item-${itemIndex}-error` : undefined"
                    >
                    <button
                      class="group-sort-editor__remove-item"
                      type="button"
                      :disabled="!store.canRemoveItem(groupIndex) || isSaving"
                      :aria-label="t('teacher.groupSortEditor.removeItem', { n: itemIndex + 1 })"
                      @click="store.removeItem(groupIndex, itemIndex)"
                    >
                      ×
                    </button>
                  </div>
                  <p
                    v-if="fieldError(`groups.${groupIndex}.items.${itemIndex}`)"
                    :id="`gs-group-${groupIndex}-item-${itemIndex}-error`"
                    class="group-sort-editor__field-error"
                    role="alert"
                  >
                    {{ fieldError(`groups.${groupIndex}.items.${itemIndex}`) }}
                  </p>
                </li>
              </ul>

              <p v-if="fieldError(`groups.${groupIndex}.items`)" class="group-sort-editor__field-error" role="alert">
                {{ fieldError(`groups.${groupIndex}.items`) }}
              </p>

              <button
                class="group-sort-editor__add-item"
                type="button"
                :disabled="!store.canAddItem(groupIndex) || isSaving"
                @click="addItem(groupIndex)"
              >
                {{ t('teacher.groupSortEditor.addItem') }}
              </button>
            </li>
          </ol>

          <p v-if="groupsError" class="group-sort-editor__field-error" role="alert">{{ groupsError }}</p>

          <button
            class="group-sort-editor__add-group"
            type="button"
            :disabled="!store.canAddGroup || isSaving"
            @click="addGroup"
          >
            {{ t('teacher.groupSortEditor.addGroup') }}
          </button>
          <p v-if="store.activity.groups.length >= MAX_GROUP_SORT_GROUPS" class="group-sort-editor__limit">
            {{ t('teacher.groupSortEditor.maxGroupsReached', { max: MAX_GROUP_SORT_GROUPS }) }}
          </p>

          <AiInlineGenerator
            kind="groupsort"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="group-sort-editor__settings-section" aria-labelledby="group-sort-settings-heading">
            <h2 id="group-sort-settings-heading" class="group-sort-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="groupsort"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="group-sort-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="group-sort-editor__unsaved">{{ t('teacher.groupSortEditor.unsaved') }}</p>
          <div class="group-sort-editor__actions">
            <button class="group-sort-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.groupSortEditor.saving') : t('teacher.groupSortEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.groupSortEditor.leaveDialog.title')"
      :text="t('teacher.groupSortEditor.leaveDialog.text')"
      :confirm-label="t('teacher.groupSortEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.groupSortEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  GROUP_SORT_ACTIVITY,
  GROUP_SORT_GROUP_NAME_MAX_LENGTH,
  GROUP_SORT_ITEM_TEXT_MAX_LENGTH,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_GROUP_SORT_GROUPS,
  MAX_GROUP_SORT_TOTAL_ITEMS,
  QUIZ_TITLE_MAX_LENGTH,
  type AiGenerateResponse,
} from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, onBeforeRouteLeave, useI18n, useLocalePath } from '#imports'
import { playUrl } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { AiInlineGenerator } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace } from '@/shared/editor'
import { issueText } from './groupSortErrors'
import { useGroupSortEditorStore } from './store'

const props = defineProps<{
  groupSortId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useGroupSortEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const groupsError = computed(() => fieldError('groups'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.groupSortEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.groupSortEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidGroups.length === 0) return t('teacher.groupSortEditor.invalid')
  return t('teacher.groupSortEditor.invalidGroups', { groups: store.invalidGroups.join(', ') })
})

watch(
  isSavedNoticeShown,
  async (isShown) => {
    copyMessage.value = ''
    if (!isShown) return
    await nextTick()
    savedNotice.value?.scrollIntoView({ block: 'center' })
  },
  { immediate: true },
)

function fieldError(key: string): string | undefined {
  const error = store.errorOf(key)
  return error === undefined ? undefined : issueText(key, error, t)
}

const groupKeys = new WeakMap<object, number>()
let nextGroupKey = 0

function groupKey(index: number): number {
  const group = store.activity.groups[index]
  if (group === undefined) return -1
  const raw = toRaw(group)
  const known = groupKeys.get(raw)
  if (known !== undefined) return known
  groupKeys.set(raw, nextGroupKey)
  return nextGroupKey++
}

async function addGroup(): Promise<void> {
  store.addGroup()
  await nextTick()
  form.value?.querySelector<HTMLInputElement>(`#gs-group-${store.activity.groups.length - 1}-name`)?.focus()
}

async function addItem(groupIndex: number): Promise<void> {
  store.addItem(groupIndex)
  await nextTick()
  const itemIndex = (store.activity.groups[groupIndex]?.items.length ?? 1) - 1
  form.value?.querySelector<HTMLInputElement>(`#gs-group-${groupIndex}-item-${itemIndex}`)?.focus()
}

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== GROUP_SORT_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, groups: result.groups })
}

async function focusFirstError(): Promise<void> {
  await nextTick()
  const invalid = form.value?.querySelectorAll<HTMLElement>('[aria-invalid="true"]')
  if (!invalid) return
  for (const element of invalid) {
    if (element.closest('[data-ai-inline]') === null) {
      element.focus()
      return
    }
  }
}

let isHandingOver = false

async function start(): Promise<void> {
  if (props.groupSortId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.groupSortId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.groupSortId)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  Object.assign(store.activity, patch)
}

async function save(): Promise<boolean> {
  const isContentValid = store.validate()
  const isSettingsValid = settings.value?.validate() ?? true
  if (!isContentValid || !isSettingsValid) {
    store.saveStatus = 'invalid'
    await focusFirstError()
    return false
  }
  const isNew = store.id === null
  const isSaved = await store.save()
  if (!isSaved) {
    if (store.saveStatus === 'invalid') await focusFirstError()
    return false
  }
  if (isNew && store.id !== null) {
    isHandingOver = true
    store.handoverId = store.id
    try {
      await navigateTo(localePath(TEACHER_PATHS.groupsort.edit(store.id)), { replace: true })
    } finally {
      store.handoverId = null
      isHandingOver = false
    }
  }
  return true
}

const previewPath = computed(() => (store.shareToken === null ? '' : localePath(`/play/${encodeURIComponent(store.shareToken)}`)))

async function copyLink(): Promise<void> {
  if (store.shareToken === null) return
  try {
    await navigator.clipboard.writeText(playUrl(store.shareToken))
    copyMessage.value = t('teacher.activities.linkCopied')
  } catch {
    copyMessage.value = t('teacher.activities.copyFailed')
  }
}

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (store.isDirty) event.preventDefault()
}

let resolveLeave: ((canLeave: boolean) => void) | null = null

function answerLeave(canLeave: boolean): void {
  resolveLeave?.(canLeave)
  resolveLeave = null
}

watch(isLeaveOpen, (isOpen) => {
  if (!isOpen) answerLeave(false)
})

onBeforeRouteLeave(() => {
  if (!store.isDirty) return true
  isLeaveOpen.value = true
  return new Promise<boolean>((resolve) => {
    resolveLeave = resolve
  })
})

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  void start()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeUnload)
  if (!isHandingOver) store.reset()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

%message {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.4;

  &::before {
    display: grid;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    margin-top: 1px;
    border-radius: 50%;
    color: var(--color-white);
    font-size: 13px;
    font-weight: 700;
    line-height: 1;
  }
}

%error {
  @extend %message;

  &::before {
    content: '!';
    content: '!' / '';
    background: var(--color-orange-dark);
  }
}

%soft-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0 18px;
  border: 0;
  border-radius: 14px;
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.2;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active:not(:disabled) {
    background: rgb(var(--rgb-blue) / 0.24);
  }
}

%pill-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 56px;
  padding: 8px 16px;
  border: 0;
  border-radius: 999px;
  font: inherit;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:disabled {
    cursor: progress;
    opacity: 0.7;
  }
}

.group-sort-editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group-sort-editor__loading {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 17px;
}

.group-sort-editor__problem {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 20px;
  border-radius: 22px;
  @include card-surface;

  p {
    margin: 0;
    font-size: 17px;
    font-weight: 500;
  }
}

.group-sort-editor__soft-button {
  @extend %soft-button;
}

.group-sort-editor__form {
  display: flex;
  flex-direction: column;
}

.group-sort-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 20px;
  padding: 18px 16px;
  border: 2px solid var(--color-green-dark);
  border-radius: 22px;
  background: rgb(var(--rgb-green) / 0.14);
}

.group-sort-editor__saved-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}

.group-sort-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 15px;
  line-height: 1.4;
}

.group-sort-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.group-sort-editor__saved-copy,
.group-sort-editor__saved-try,
.group-sort-editor__saved-link {
  @extend %soft-button;

  font-size: 15px;
}

.group-sort-editor__saved-copy {
  background: var(--color-blue);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.group-sort-editor__saved-copy-status {
  margin: 0;
  color: var(--color-green-dark);
  font-size: 14px;
  font-weight: 600;
  min-height: 1.2em;
}

.group-sort-editor__label {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.3;
}

.group-sort-editor__title-input {
  width: 100%;
  min-height: 60px;
  margin-top: 8px;
  padding: 12px 16px;
  border: 2px solid var(--color-text-muted);
  border-radius: 18px;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
  transition: border-color 0.2s ease;

  &::placeholder {
    color: var(--color-text-muted);
    font-weight: 400;
  }

  &:focus {
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.group-sort-editor__group-select {
  margin-top: 0;
}

.group-sort-editor__field-error {
  @extend %error;

  margin-top: 8px;
}

.group-sort-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 2px solid rgb(var(--rgb-blue) / 0.13);
}

.group-sort-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.group-sort-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.group-sort-editor__hint {
  margin: 6px 0 0;
  color: var(--color-text-muted);
  font-size: 15px;
  line-height: 1.4;
}

.group-sort-editor__groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.group-sort-editor__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 22px;
  @include card-surface;
}

.group-sort-editor__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.group-sort-editor__card-number {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 700;
  color: var(--color-blue-dark);
}

.group-sort-editor__remove-group {
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 10px;
  background: rgb(var(--rgb-orange) / 0.12);
  color: var(--color-orange-dark);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.group-sort-editor__sub-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.group-sort-editor__sub-label--items {
  margin: 8px 0 0;
}

.group-sort-editor__input {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  padding: 10px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.28);
  border-radius: 14px;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: 16px;
  font-weight: 500;
  transition: border-color 0.2s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.group-sort-editor__input--name {
  font-weight: 700;
}

.group-sort-editor__items {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.group-sort-editor__item-row {
  display: flex;
  flex-direction: column;
}

.group-sort-editor__item-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.group-sort-editor__remove-item {
  flex: none;
  width: 44px;
  height: 46px;
  border: 0;
  border-radius: 12px;
  background: rgb(var(--rgb-night) / 0.08);
  color: var(--color-text);
  font: inherit;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.group-sort-editor__add-item {
  @extend %soft-button;

  align-self: flex-start;
  min-height: 42px;
  margin-top: 4px;
  padding: 0 14px;
  font-size: 15px;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.group-sort-editor__add-group {
  @extend %soft-button;

  width: 100%;
  margin-top: 14px;
  border-radius: 18px;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.group-sort-editor__limit {
  margin: 8px 0 0;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
}

.group-sort-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.group-sort-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;
  padding-top: 20px;
  border-top: 2px solid rgb(var(--rgb-blue) / 0.13);

  @include desktop {
    gap: 0;
    margin-top: 0;
    padding-top: 0;
    border-top: 0;
  }
}

.group-sort-editor__settings-title {
  @include editor-settings-title;
}

.group-sort-editor__error-text {
  @extend %error;

  margin: 0;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgb(var(--rgb-orange) / 0.14);
}

.group-sort-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.group-sort-editor__actions {
  display: flex;
  justify-content: center;
}

.group-sort-editor__save {
  @include editor-save-button;
}
</style>
