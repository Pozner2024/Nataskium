<template>
  <div class="fill-blanks-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.fillBlanksEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="fill-blanks-editor__problem">
      <p role="alert">{{ t('teacher.fillBlanksEditor.notFound') }}</p>
      <NuxtLink class="fill-blanks-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.fillBlanksEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="fill-blanks-editor__problem">
      <p role="alert">{{ t('teacher.fillBlanksEditor.loadError') }}</p>
      <button class="fill-blanks-editor__soft-button" type="button" @click="start">{{ t('teacher.fillBlanksEditor.retry') }}</button>
    </div>

    <form v-else ref="form" class="fill-blanks-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="fillblanks" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="fill-blanks-editor__saved">
              <p class="fill-blanks-editor__saved-title">{{ t('teacher.fillBlanksEditor.saved') }}</p>
              <p class="fill-blanks-editor__saved-hint">{{ t('teacher.fillBlanksEditor.savedHint') }}</p>
              <div class="fill-blanks-editor__saved-actions">
                <button class="fill-blanks-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="fill-blanks-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="fill-blanks-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.fillBlanksEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="fill-blanks-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="fill-blanks-editor__meta-field">
            <label class="fill-blanks-editor__label" for="fill-blanks-title">{{ t('teacher.fillBlanksEditor.titleLabel') }}</label>
            <input
              id="fill-blanks-title"
              v-model="store.fillBlanks.title"
              class="fill-blanks-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.fillBlanksEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'fill-blanks-title-error' : undefined"
            >
            <p v-if="titleError" id="fill-blanks-title-error" class="fill-blanks-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="fill-blanks-editor__meta-field">
            <GroupSelect
              class="fill-blanks-editor__group"
              :model-value="store.fillBlanks.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.fillBlanks.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="fill-blanks-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <div class="fill-blanks-editor__text-head">
            <h2 id="fill-blanks-text-heading" class="fill-blanks-editor__text-title">{{ t('teacher.fillBlanksEditor.textHeading') }}</h2>
            <p class="fill-blanks-editor__blanks-count">
              {{ t('teacher.fillBlanksEditor.bankCount', { count: store.blanksCount, max: MAX_FILL_BLANKS }) }}
            </p>
          </div>
          <p class="fill-blanks-editor__hint">
            {{ t('teacher.fillBlanksEditor.textHint', { min: MIN_FILL_BLANKS, max: MAX_FILL_BLANKS }) }}
          </p>

          <section class="fill-blanks-editor__card" aria-labelledby="fill-blanks-text-heading">
            <div class="fill-blanks-editor__field-head">
              <label class="fill-blanks-editor__field-label" for="fill-blanks-text">{{ t('teacher.fillBlanksEditor.textLabel') }}</label>
              <span class="fill-blanks-editor__counter" :class="{ 'fill-blanks-editor__counter--over': isTextOverLimit }" aria-hidden="true">
                {{ t('teacher.fillBlanksEditor.textCounter', { count: store.segmentsLength, max: MAX_FILL_BLANKS_TEXT_LENGTH }) }}
              </span>
            </div>

            <div class="fill-blanks-editor__toolbar">
              <button
                class="fill-blanks-editor__mark-blank"
                type="button"
                :disabled="!canWrap || isSaving"
                @mousedown.prevent
                @click="markSelection"
              >
                {{ t('teacher.fillBlanksEditor.markBlank') }}
              </button>
              <p class="fill-blanks-editor__toolbar-hint">{{ t('teacher.fillBlanksEditor.markBlankHint') }}</p>
            </div>

            <textarea
              id="fill-blanks-text"
              ref="textArea"
              v-model="store.fillBlanks.text"
              class="fill-blanks-editor__textarea"
              :rows="textRows"
              :placeholder="t('teacher.fillBlanksEditor.textPlaceholder')"
              :disabled="isSaving"
              :aria-invalid="textError !== undefined"
              :aria-describedby="textDescribedBy"
              @select="syncSelection"
              @keyup="syncSelection"
              @mouseup="syncSelection"
              @touchend="syncSelection"
              @input="syncSelection"
              @focus="syncSelection"
            />
            <span id="fill-blanks-text-count" class="fill-blanks-editor__sr-only">
              {{ t('teacher.fillBlanksEditor.textSrCounter', { count: store.segmentsLength, max: MAX_FILL_BLANKS_TEXT_LENGTH }) }}
            </span>
            <p v-if="textError" id="fill-blanks-text-error" class="fill-blanks-editor__field-error" role="alert">{{ textError }}</p>
          </section>

          <section class="fill-blanks-editor__card" aria-labelledby="fill-blanks-preview-heading">
            <div class="fill-blanks-editor__preview-head">
              <h3 id="fill-blanks-preview-heading" class="fill-blanks-editor__subhead">{{ t('teacher.fillBlanksEditor.previewHeading') }}</h3>
              <p class="fill-blanks-editor__empty-hint">{{ t('teacher.fillBlanksEditor.previewStudentHint') }}</p>
            </div>
            <p v-if="isPreviewEmpty" class="fill-blanks-editor__empty-hint">{{ t('teacher.fillBlanksEditor.previewEmpty') }}</p>
            <p v-else class="fill-blanks-editor__preview">
              <template v-for="(segment, index) in store.segments" :key="index">
                <template v-if="segment">{{ segment }}</template>
                <button
                  v-if="index < store.spans.length"
                  class="fill-blanks-editor__blank-chip"
                  :class="{ 'fill-blanks-editor__blank-chip--invalid': isBlankInvalid(index) }"
                  type="button"
                  :disabled="isSaving"
                  :aria-label="t('teacher.fillBlanksEditor.previewBlankRemove', { word: store.spans[index]!.word })"
                  @click="store.unmarkBlank(index)"
                >
                  <span>{{ store.spans[index]!.word }}</span>
                  <span class="fill-blanks-editor__blank-x" aria-hidden="true">×</span>
                </button>
              </template>
            </p>
          </section>

          <section class="fill-blanks-editor__card" aria-labelledby="fill-blanks-bank-heading">
            <div class="fill-blanks-editor__field-head">
              <h3 id="fill-blanks-bank-heading" class="fill-blanks-editor__subhead">{{ t('teacher.fillBlanksEditor.bankHeading') }}</h3>
              <span class="fill-blanks-editor__counter">
                {{ t('teacher.fillBlanksEditor.bankCount', { count: store.blanksCount, max: MAX_FILL_BLANKS }) }}
              </span>
            </div>
            <p v-if="store.blanksCount === 0" class="fill-blanks-editor__empty-hint">{{ t('teacher.fillBlanksEditor.bankEmpty') }}</p>
            <ul v-else class="fill-blanks-editor__bank-list">
              <li
                v-for="(span, index) in store.spans"
                :key="`${index}-${span.word}`"
                class="fill-blanks-editor__bank-item"
                :class="{ 'fill-blanks-editor__bank-item--invalid': isBlankInvalid(index) }"
              >
                {{ span.word }}
              </li>
            </ul>
            <p v-if="store.blanksCount < MIN_FILL_BLANKS" id="fill-blanks-min-blanks" class="fill-blanks-editor__limit">
              {{ t('teacher.fillBlanksEditor.minReached', { min: MIN_FILL_BLANKS }) }}
            </p>
            <p v-if="store.blanksCount >= MAX_FILL_BLANKS" id="fill-blanks-max-blanks" class="fill-blanks-editor__limit">
              {{ t('teacher.fillBlanksEditor.maxReached', { max: MAX_FILL_BLANKS }) }}
            </p>
          </section>

          <AiInlineGenerator
            kind="fillblanks"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="fill-blanks-editor__settings-section" aria-labelledby="fill-blanks-settings-heading">
            <h2 id="fill-blanks-settings-heading" class="fill-blanks-editor__settings-title">{{ t('teacher.quizEditor.settings.title') }}</h2>
            <ActivitySettings
              ref="settings"
              :settings="store.fillBlanks"
              :disabled="isSaving"
              kind="fillblanks"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="fill-blanks-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="fill-blanks-editor__unsaved">{{ t('teacher.fillBlanksEditor.unsaved') }}</p>
          <div class="fill-blanks-editor__actions">
            <button class="fill-blanks-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.fillBlanksEditor.saving') : t('teacher.fillBlanksEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.fillBlanksEditor.leaveDialog.title')"
      :text="t('teacher.fillBlanksEditor.leaveDialog.text')"
      :confirm-label="t('teacher.fillBlanksEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.fillBlanksEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  FILL_BLANKS_ACTIVITY,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_FILL_BLANKS,
  MAX_FILL_BLANKS_TEXT_LENGTH,
  MIN_FILL_BLANKS,
  QUIZ_TITLE_MAX_LENGTH,
  type AiGenerateResponse,
} from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useI18n, useLocalePath } from '#imports'
import { playUrl } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { AiInlineGenerator } from '@/features/ai-activity-form'
import { authorizedRequest, useSessionDraft } from '@/features/auth'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace, onBeforeEditorLeave } from '@/shared/editor'
import { issueText } from './fillBlanksErrors'
import { wrapSelectionAsBlank } from './fillBlanksParser'
import { useFillBlanksEditorStore } from './store'

const MIN_TEXT_ROWS = 6
const MAX_TEXT_ROWS = 14
const CHARS_PER_ROW_ON_PHONE = 30

const props = defineProps<{
  fillBlanksId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useFillBlanksEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const textArea = useTemplateRef<HTMLTextAreaElement>('textArea')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const selection = ref({ start: 0, end: 0 })
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const isSaving = computed(() => store.saveStatus === 'saving')
const isTextOverLimit = computed(() => store.segmentsLength > MAX_FILL_BLANKS_TEXT_LENGTH)
const isPreviewEmpty = computed(() => store.blanksCount === 0 && store.fillBlanks.text.trim() === '')
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))

const textError = computed(() => {
  const direct =
    store.errorOf('text') ??
    store.errorOf('blanks') ??
    store.errorOf('segments')
  if (direct !== undefined) {
    const key = store.errorOf('text') !== undefined ? 'text' : store.errorOf('blanks') !== undefined ? 'blanks' : 'segments'
    return issueText(key, direct, t)
  }
  const blankIssue = store.firstErrorIn('blanks.')
  if (blankIssue !== undefined) return issueText(blankIssue.key, blankIssue.error, t)
  const segmentIssue = store.firstErrorIn('segments.')
  if (segmentIssue !== undefined) return issueText(segmentIssue.key, segmentIssue.error, t)
  return undefined
})

const textDescribedBy = computed(() =>
  textError.value === undefined ? 'fill-blanks-text-count' : 'fill-blanks-text-error fill-blanks-text-count',
)

const textRows = computed(() => {
  const lineCount = store.fillBlanks.text.split('\n').length
  const wrappedRows = Math.ceil(store.fillBlanks.text.length / CHARS_PER_ROW_ON_PHONE)
  return Math.min(MAX_TEXT_ROWS, Math.max(MIN_TEXT_ROWS, lineCount, wrappedRows))
})

const wrapPreview = computed(() =>
  wrapSelectionAsBlank(store.fillBlanks.text, selection.value.start, selection.value.end, store.blanksCount),
)
const canWrap = computed(() => wrapPreview.value.wrapped)

const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.fillBlanksEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.fillBlanksEditor.saveFailed')
  if (store.saveStatus === 'invalid') return t('teacher.fillBlanksEditor.invalid')
  return ''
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

function isBlankInvalid(index: number): boolean {
  return (
    store.duplicateBlankIndexes.has(index) ||
    store.tooLongBlankIndexes.has(index) ||
    store.errorOf(`blanks.${index}`) !== undefined
  )
}

function syncSelection(): void {
  const el = textArea.value
  if (!el) return
  selection.value = { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 }
}

async function markSelection(): Promise<void> {
  syncSelection()
  const result = wrapSelectionAsBlank(store.fillBlanks.text, selection.value.start, selection.value.end, store.blanksCount)
  if (!result.wrapped) return
  store.fillBlanks.text = result.text
  selection.value = { start: result.selectionStart, end: result.selectionEnd }
  await nextTick()
  const el = textArea.value
  if (!el) return
  el.focus({ preventScroll: true })
  el.setSelectionRange(result.selectionStart, result.selectionEnd)
}

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== FILL_BLANKS_ACTIVITY) return
  store.applyInlineGenerated({
    title: result.title,
    segments: result.content.segments,
    blanks: result.content.blanks,
  })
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
  if (props.fillBlanksId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.fillBlanksId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.fillBlanksId)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  Object.assign(store.fillBlanks, patch)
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
      await navigateTo(localePath(TEACHER_PATHS.fillblanks.edit(store.id)), { replace: true })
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

useSessionDraft(() => store.isDirty)

onBeforeEditorLeave((to) => {
  if (!store.isDirty) return true
  if (store.handoverId !== null && to.path.endsWith(`/${store.handoverId}`)) return true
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
  font-size: var(--text-m);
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
    font-size: var(--text-s);
    font-weight: 700;
    line-height: 1;
  }
}

// Текст ошибки тёмный, знак оранжевый: оранжево-тёмный текст на белом дал бы 3.6:1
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
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-l);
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
  border-radius: var(--radius-pill);
  font: inherit;
  font-size: var(--text-l);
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

.fill-blanks-editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.fill-blanks-editor__loading {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-l);
}

.fill-blanks-editor__problem {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 20px;
  border-radius: var(--radius-l);
  @include card-surface;

  p {
    margin: 0;
    font-size: var(--text-l);
    font-weight: 500;
  }
}

.fill-blanks-editor__soft-button {
  @extend %soft-button;
}

.fill-blanks-editor__form {
  display: flex;
  flex-direction: column;
}

.fill-blanks-editor__label {
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.3;
}

.fill-blanks-editor__title-input {
  width: 100%;
  min-height: 60px;
  margin-top: 8px;
  padding: 12px 16px;
  border: 2px solid var(--color-text-muted);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-xl);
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

.fill-blanks-editor__group {
  margin-top: 0;
}

.fill-blanks-editor__field-error {
  @extend %error;

  margin-top: 8px;
}

.fill-blanks-editor__text-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 2px solid rgb(var(--rgb-blue) / 0.13);
}

.fill-blanks-editor__text-title {
  margin: 0;
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.fill-blanks-editor__blanks-count {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-l);
  font-weight: 500;
  white-space: nowrap;
}

.fill-blanks-editor__hint {
  margin: 8px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
  line-height: 1.4;
}

.fill-blanks-editor__card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.fill-blanks-editor__field-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.fill-blanks-editor__field-label {
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.3;
}

.fill-blanks-editor__subhead {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
}

.fill-blanks-editor__counter {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.fill-blanks-editor__counter--over {
  color: var(--color-text);
  font-weight: 700;
}

.fill-blanks-editor__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.fill-blanks-editor__mark-blank {
  @extend %soft-button;

  min-height: 44px;
  padding: 8px 16px;
  font-size: var(--text-m);

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
}

.fill-blanks-editor__toolbar-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
}

.fill-blanks-editor__textarea {
  width: 100%;
  min-height: 160px;
  padding: 14px 16px;
  border: 2px solid var(--color-text-muted);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  // Минимум 16px, чтобы iOS Safari не увеличивал страницу при фокусе
  font-size: var(--text-l);
  line-height: 1.5;
  resize: vertical;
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

.fill-blanks-editor__empty-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
  line-height: 1.45;
}

.fill-blanks-editor__preview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.fill-blanks-editor__preview {
  margin: 0;
  font-size: var(--text-l);
  line-height: 1.85;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.fill-blanks-editor__blank-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-height: 36px;
  margin-inline: 3px;
  padding: 4px 10px;
  border: 2px solid var(--color-blue);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  vertical-align: baseline;
  overflow-wrap: anywhere;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease, border-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.18);
    }
  }
}

.fill-blanks-editor__blank-chip--invalid {
  border-color: var(--color-orange-dark);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
}

.fill-blanks-editor__blank-x {
  flex: none;
  font-size: var(--text-l);
  line-height: 1;
}

.fill-blanks-editor__bank-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.fill-blanks-editor__bank-item {
  max-width: 100%;
  padding: 8px 12px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.fill-blanks-editor__bank-item--invalid {
  border-color: var(--color-orange-dark);
  background: rgb(var(--rgb-orange) / 0.12);
}

.fill-blanks-editor__limit {
  margin: 4px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
  line-height: 1.4;
}

.fill-blanks-editor__saved {
  margin-bottom: 20px;
  padding: 18px 16px;
  border-radius: var(--radius-l);
  background: rgb(var(--rgb-green) / 0.14);
}

.fill-blanks-editor__saved-title {
  @extend %message;

  font-size: var(--text-xl);
  font-weight: 700;

  &::before {
    content: '✓';
    content: '✓' / '';
    background: var(--color-green-dark);
  }
}

.fill-blanks-editor__saved-hint {
  margin: 6px 0 0;
  font-size: var(--text-m);
  line-height: 1.4;
}

.fill-blanks-editor__saved-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;

  @include tablet {
    flex-direction: row;
    flex-wrap: wrap;
  }
}

.fill-blanks-editor__saved-copy {
  @extend %pill-button;

  background: var(--color-white);
  color: var(--color-blue-dark);

  @include tablet {
    width: auto;
    padding-inline: 22px;
  }
}

.fill-blanks-editor__saved-link {
  @extend %pill-button;

  background: var(--color-blue-action);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }

  @include tablet {
    width: auto;
    padding-inline: 22px;
  }
}

.fill-blanks-editor__saved-try {
  @extend %pill-button;

  background: var(--color-green);
  color: var(--color-text);
  text-decoration: none;

  @include tablet {
    width: auto;
    padding-inline: 22px;
  }
}

.fill-blanks-editor__saved-copy-status {
  margin: 8px 0 0;
  font-size: var(--text-m);
  font-weight: 500;

  &:empty {
    display: none;
  }
}

.fill-blanks-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.fill-blanks-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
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

.fill-blanks-editor__settings-title {
  @include editor-settings-title;
}

.fill-blanks-editor__error-text {
  @extend %error;

  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
}

.fill-blanks-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.fill-blanks-editor__actions {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include tablet {
    align-items: center;
  }

  @include desktop {
    align-items: stretch;
  }
}

.fill-blanks-editor__save {
  @include editor-save-button;
}

.fill-blanks-editor__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .fill-blanks-editor__soft-button,
  .fill-blanks-editor__title-input,
  .fill-blanks-editor__textarea,
  .fill-blanks-editor__mark-blank,
  .fill-blanks-editor__blank-chip,
  .fill-blanks-editor__save,
  .fill-blanks-editor__saved-copy,
  .fill-blanks-editor__saved-link {
    transition: none;
  }

  .fill-blanks-editor__save:active,
  .fill-blanks-editor__saved-copy:active,
  .fill-blanks-editor__saved-link:active {
    transform: none;
  }
}
</style>
