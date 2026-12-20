<template>
  <div class="anagram-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.anagramEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="anagram-editor__problem">
      <p role="alert">{{ t('teacher.anagramEditor.notFound') }}</p>
      <NuxtLink class="anagram-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.anagramEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="anagram-editor__problem">
      <p role="alert">{{ t('teacher.anagramEditor.loadError') }}</p>
      <button class="anagram-editor__soft-button" type="button" @click="start">
        {{ t('teacher.anagramEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="anagram-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="anagram" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="anagram-editor__saved">
              <p class="anagram-editor__saved-title">{{ t('teacher.anagramEditor.saved') }}</p>
              <p class="anagram-editor__saved-hint">{{ t('teacher.anagramEditor.savedHint') }}</p>
              <div class="anagram-editor__saved-actions">
                <button class="anagram-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="anagram-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="anagram-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.anagramEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="anagram-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="anagram-editor__meta-field">
            <label class="anagram-editor__label" for="anagram-title">{{ t('teacher.anagramEditor.titleLabel') }}</label>
            <input
              id="anagram-title"
              v-model="store.activity.title"
              class="anagram-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.anagramEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'anagram-title-error' : undefined"
            >
            <p v-if="titleError" id="anagram-title-error" class="anagram-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="anagram-editor__meta-field">
            <GroupSelect
              class="anagram-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="anagram-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <div class="anagram-editor__section-head">
            <h2 id="anagram-words-heading" class="anagram-editor__section-title">
              {{ t('teacher.anagramEditor.wordsHeading') }}
            </h2>
            <p class="anagram-editor__counter">
              {{ t('teacher.anagramEditor.wordsCount', { count: store.activity.items.length, max: MAX_ANAGRAM_ITEMS }) }}
            </p>
          </div>
          <p class="anagram-editor__hint">{{ t('teacher.anagramEditor.wordsHint') }}</p>

          <ol class="anagram-editor__items" aria-labelledby="anagram-words-heading">
            <li v-for="(item, index) in store.activity.items" :key="itemKey(index)" class="anagram-editor__card">
              <div class="anagram-editor__card-head">
                <span class="anagram-editor__card-number">
                  {{ t('teacher.anagramEditor.wordLabel', { n: index + 1 }) }}
                </span>
                <button
                  class="anagram-editor__remove"
                  type="button"
                  :disabled="!store.canRemoveItem || isSaving"
                  @click="store.removeItem(index)"
                >
                  {{ t('teacher.anagramEditor.removeWord') }}
                </button>
              </div>

              <label class="anagram-editor__sub-label" :for="`anagram-word-${index}`">
                {{ t('teacher.anagramEditor.wordFieldLabel') }}
              </label>
              <input
                :id="`anagram-word-${index}`"
                v-model="item.word"
                class="anagram-editor__input anagram-editor__input--word"
                type="text"
                :maxlength="ANAGRAM_WORD_MAX_LENGTH"
                :placeholder="t('teacher.anagramEditor.wordPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`items.${index}.word`) !== undefined"
                :aria-describedby="fieldError(`items.${index}.word`) ? `anagram-word-${index}-error` : undefined"
              >
              <p
                v-if="fieldError(`items.${index}.word`)"
                :id="`anagram-word-${index}-error`"
                class="anagram-editor__field-error"
                role="alert"
              >
                {{ fieldError(`items.${index}.word`) }}
              </p>

              <label class="anagram-editor__sub-label anagram-editor__sub-label--hint" :for="`anagram-hint-${index}`">
                {{ t('teacher.anagramEditor.hintFieldLabel') }}
              </label>
              <input
                :id="`anagram-hint-${index}`"
                v-model="item.hint"
                class="anagram-editor__input"
                type="text"
                :maxlength="ANAGRAM_HINT_MAX_LENGTH"
                :placeholder="t('teacher.anagramEditor.hintPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`items.${index}.hint`) !== undefined"
                :aria-describedby="fieldError(`items.${index}.hint`) ? `anagram-hint-${index}-error` : undefined"
              >
              <p
                v-if="fieldError(`items.${index}.hint`)"
                :id="`anagram-hint-${index}-error`"
                class="anagram-editor__field-error"
                role="alert"
              >
                {{ fieldError(`items.${index}.hint`) }}
              </p>
            </li>
          </ol>

          <p v-if="itemsError" class="anagram-editor__field-error" role="alert">{{ itemsError }}</p>

          <button
            class="anagram-editor__add"
            type="button"
            :disabled="!store.canAddItem || isSaving"
            @click="addItem"
          >
            {{ t('teacher.anagramEditor.addWord') }}
          </button>
          <p v-if="!store.canAddItem" class="anagram-editor__limit">
            {{ t('teacher.anagramEditor.maxReached', { max: MAX_ANAGRAM_ITEMS }) }}
          </p>

          <AiInlineGenerator
            kind="anagram"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            :max-count="remainingItemsForAi"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="anagram-editor__settings-section" aria-labelledby="anagram-settings-heading">
            <h2 id="anagram-settings-heading" class="anagram-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="anagram"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="anagram-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="anagram-editor__unsaved">{{ t('teacher.anagramEditor.unsaved') }}</p>
          <div class="anagram-editor__actions">
            <button class="anagram-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.anagramEditor.saving') : t('teacher.anagramEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.anagramEditor.leaveDialog.title')"
      :text="t('teacher.anagramEditor.leaveDialog.text')"
      :confirm-label="t('teacher.anagramEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.anagramEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  ANAGRAM_ACTIVITY,
  ANAGRAM_HINT_MAX_LENGTH,
  ANAGRAM_WORD_MAX_LENGTH,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_ANAGRAM_ITEMS,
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
import { issueText } from './anagramErrors'
import { useAnagramEditorStore } from './store'

const props = defineProps<{
  anagramId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useAnagramEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const itemsError = computed(() => fieldError('items'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.anagramEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.anagramEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidItems.length === 0) return t('teacher.anagramEditor.invalid')
  return t('teacher.anagramEditor.invalidWords', { words: store.invalidItems.join(', ') })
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

const itemKeys = new WeakMap<object, number>()
let nextItemKey = 0

function itemKey(index: number): number {
  const item = store.activity.items[index]
  if (item === undefined) return -1
  const raw = toRaw(item)
  const known = itemKeys.get(raw)
  if (known !== undefined) return known
  itemKeys.set(raw, nextItemKey)
  return nextItemKey++
}

async function addItem(): Promise<void> {
  store.addItem()
  await nextTick()
  form.value?.querySelector<HTMLInputElement>(`#anagram-word-${store.activity.items.length - 1}`)?.focus()
}

const remainingItemsForAi = computed(() => {
  const isAllBlank = store.activity.items.every((item) => item.word.trim() === '' && item.hint.trim() === '')
  return isAllBlank ? MAX_ANAGRAM_ITEMS : Math.max(0, MAX_ANAGRAM_ITEMS - store.activity.items.length)
})

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== ANAGRAM_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, items: result.items })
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
  if (props.anagramId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.anagramId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.anagramId)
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
      await navigateTo(localePath(TEACHER_PATHS.anagram.edit(store.id)), { replace: true })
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

.anagram-editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.anagram-editor__loading {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 17px;
}

.anagram-editor__problem {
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

.anagram-editor__soft-button {
  @extend %soft-button;
}

.anagram-editor__form {
  display: flex;
  flex-direction: column;
}

.anagram-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 20px;
  padding: 18px 16px;
  border: 2px solid var(--color-green-dark);
  border-radius: 22px;
  background: rgb(var(--rgb-green) / 0.14);
}

.anagram-editor__saved-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}

.anagram-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 15px;
  line-height: 1.4;
}

.anagram-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.anagram-editor__saved-copy,
.anagram-editor__saved-try,
.anagram-editor__saved-link {
  @extend %soft-button;

  font-size: 15px;
}

.anagram-editor__saved-copy {
  background: var(--color-blue);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.anagram-editor__saved-copy-status {
  margin: 0;
  color: var(--color-green-dark);
  font-size: 14px;
  font-weight: 600;
  min-height: 1.2em;
}

.anagram-editor__label {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.3;
}

.anagram-editor__title-input {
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

.anagram-editor__group-select {
  margin-top: 0;
}

.anagram-editor__field-error {
  @extend %error;

  margin-top: 8px;
}

.anagram-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 2px solid rgb(var(--rgb-blue) / 0.13);
}

.anagram-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.anagram-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.anagram-editor__hint {
  margin: 6px 0 0;
  color: var(--color-text-muted);
  font-size: 15px;
  line-height: 1.4;
}

.anagram-editor__items {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.anagram-editor__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 22px;
  @include card-surface;
}

.anagram-editor__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.anagram-editor__card-number {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 700;
  color: var(--color-blue-dark);
}

.anagram-editor__remove {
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

.anagram-editor__sub-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.anagram-editor__sub-label--hint {
  margin-top: 4px;
}

.anagram-editor__input {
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

.anagram-editor__input--word {
  font-weight: 700;
}

.anagram-editor__add {
  @extend %soft-button;

  width: 100%;
  margin-top: 14px;
  border-radius: 18px;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.anagram-editor__limit {
  margin: 8px 0 0;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
}

.anagram-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.anagram-editor__settings-section {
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

.anagram-editor__settings-title {
  @include editor-settings-title;
}

.anagram-editor__error-text {
  @extend %error;

  margin: 0;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgb(var(--rgb-orange) / 0.14);
}

.anagram-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.anagram-editor__actions {
  display: flex;
  justify-content: center;
}

.anagram-editor__save {
  @include editor-save-button;
}
</style>
