<template>
  <div class="ws-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.wordSearchEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="ws-editor__state">
      <p>{{ t('teacher.wordSearchEditor.notFound') }}</p>
      <NuxtLink class="ws-editor__back" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.wordSearchEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="ws-editor__state">
      <p>{{ t('teacher.wordSearchEditor.loadError') }}</p>
      <button class="ws-editor__retry" type="button" @click="retryLoad">
        {{ t('teacher.wordSearchEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="ws-editor__form" novalidate @submit.prevent="submit">
      <h1 class="ws-editor__title">
        {{ props.wordSearchId ? t('teacher.wordSearchEditor.editHeading') : t('teacher.wordSearchEditor.newHeading') }}
      </h1>

      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="wordsearch" />
        </template>

        <template #notice>
          <div v-if="isSavedNoticeShown" ref="savedNotice" class="ws-editor__saved" role="status">
            <p class="ws-editor__saved-title">{{ t('teacher.wordSearchEditor.saved') }}</p>
            <div class="ws-editor__saved-actions">
              <button class="ws-editor__saved-btn ws-editor__saved-btn--primary" type="button" @click="copyShareLink">
                {{ t('teacher.wordSearchEditor.copyLink') }}
              </button>
              <NuxtLink v-if="sharePath" class="ws-editor__saved-btn" :to="sharePath">
                {{ t('teacher.wordSearchEditor.openPlay') }}
              </NuxtLink>
              <NuxtLink class="ws-editor__saved-btn" :to="localePath(TEACHER_PATHS.activities)">
                {{ t('teacher.wordSearchEditor.toActivities') }}
              </NuxtLink>
            </div>
            <p v-if="copyMessage" class="ws-editor__copy-status">{{ copyMessage }}</p>
          </div>
        </template>

        <template #meta>
          <div class="ws-editor__field">
            <label class="ws-editor__label" for="ws-title">{{ t('teacher.wordSearchEditor.titleLabel') }}</label>
            <input
              id="ws-title"
              v-model="store.activity.title"
              class="ws-editor__input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.wordSearchEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'ws-title-error' : undefined"
            >
            <p v-if="titleError" id="ws-title-error" class="ws-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="ws-editor__field">
            <GroupSelect
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="ws-group-error" class="ws-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <p class="ws-editor__hint">{{ t('teacher.wordSearchEditor.wordsHint') }}</p>

          <ol class="ws-editor__list">
            <li v-for="(_, index) in store.activity.words" :key="index" class="ws-editor__card">
              <div class="ws-editor__card-head">
                <label class="ws-editor__card-num" :for="`ws-word-${index}`">
                  {{ t('teacher.wordSearchEditor.wordTitle', { n: index + 1 }) }}
                </label>
                <button
                  v-if="store.canRemoveWord"
                  class="ws-editor__remove"
                  type="button"
                  :disabled="isSaving"
                  @click="store.removeWord(index)"
                >
                  {{ t('teacher.wordSearchEditor.removeWord') }}
                </button>
              </div>

              <input
                :id="`ws-word-${index}`"
                v-model="store.activity.words[index]"
                class="ws-editor__input"
                type="text"
                :maxlength="WORD_SEARCH_WORD_MAX_LENGTH"
                :placeholder="t('teacher.wordSearchEditor.wordPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`words.${index}`) !== undefined"
                :aria-describedby="fieldError(`words.${index}`) ? `ws-word-${index}-error` : undefined"
                @input="scheduleLayoutRecompute"
              >
              <p
                v-if="fieldError(`words.${index}`)"
                :id="`ws-word-${index}-error`"
                class="ws-editor__field-error"
                role="alert"
              >
                {{ fieldError(`words.${index}`) }}
              </p>
            </li>
          </ol>

          <p v-if="wordsError" class="ws-editor__field-error" role="alert">{{ wordsError }}</p>

          <button
            class="ws-editor__add"
            type="button"
            :disabled="!store.canAddWord || isSaving"
            @click="addWord"
          >
            {{ t('teacher.wordSearchEditor.addWord') }}
          </button>
          <p v-if="!store.canAddWord" class="ws-editor__limit">
            {{ t('teacher.wordSearchEditor.maxReached', { max: MAX_WORD_SEARCH_WORDS }) }}
          </p>

          <AiInlineGenerator
            :kind="WORD_SEARCH_ACTIVITY"
            :max-count="remainingAiSlots"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            @generated="onInlineGenerated"
          />

          <div class="ws-editor__option">
            <label class="ws-editor__toggle">
              <input
                type="checkbox"
                class="ws-editor__checkbox"
                :checked="store.activity.allowDiagonals"
                :disabled="isSaving"
                aria-describedby="ws-diagonals-hint"
                @change="onDiagonalsChange"
              >
              <span class="ws-editor__toggle-label">{{ t('teacher.wordSearchEditor.allowDiagonalsLabel') }}</span>
            </label>
            <p id="ws-diagonals-hint" class="ws-editor__option-hint">
              {{ t('teacher.wordSearchEditor.allowDiagonalsHint') }}
            </p>
          </div>

          <WordSearchPreviewGrid
            :layout="store.layout"
            :unplaced-indexes="store.unplacedIndexes"
            :disabled="isSaving"
            @rebuild="store.rebuildGrid()"
          />
        </template>

        <template #settings>
          <section class="ws-editor__settings-section" aria-labelledby="ws-settings-heading">
            <h2 id="ws-settings-heading" class="ws-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="wordsearch"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="ws-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="ws-editor__unsaved">{{ t('teacher.wordSearchEditor.unsaved') }}</p>
          <div class="ws-editor__actions">
            <button class="ws-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.wordSearchEditor.saving') : t('teacher.wordSearchEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.wordSearchEditor.leaveDialog.title')"
      :text="t('teacher.wordSearchEditor.leaveDialog.text')"
      :confirm-label="t('teacher.wordSearchEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.wordSearchEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_WORD_SEARCH_WORDS,
  QUIZ_TITLE_MAX_LENGTH,
  WORD_SEARCH_ACTIVITY,
  WORD_SEARCH_WORD_MAX_LENGTH,
  type AiGenerateResponse,
} from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, onBeforeRouteLeave, useI18n, useLocalePath } from '#imports'
import { playUrl } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { AiInlineGenerator } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace } from '@/shared/editor'
import WordSearchPreviewGrid from './components/WordSearchPreviewGrid.vue'
import { useWordSearchEditorStore } from './store'
import { issueText } from './wordSearchErrors'

const LAYOUT_DEBOUNCE_MS = 250

const props = defineProps<{
  wordSearchId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useWordSearchEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const remainingAiSlots = computed(() => {
  const isAllBlank = store.activity.words.every((w) => w.trim() === '')
  return isAllBlank ? MAX_WORD_SEARCH_WORDS : Math.max(0, MAX_WORD_SEARCH_WORDS - store.activity.words.length)
})
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const wordsError = computed(() => fieldError('words'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const copyMessage = ref('')
const isLeaveOpen = ref(false)
let layoutTimer: ReturnType<typeof setTimeout> | null = null

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.wordSearchEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.wordSearchEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidWords.length === 0) return t('teacher.wordSearchEditor.invalid')
  return t('teacher.wordSearchEditor.invalidWords', { words: store.invalidWords.join(', ') })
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

function scheduleLayoutRecompute(): void {
  if (layoutTimer !== null) clearTimeout(layoutTimer)
  layoutTimer = setTimeout(() => {
    layoutTimer = null
    store.recomputeLayout(false)
  }, LAYOUT_DEBOUNCE_MS)
}

function fieldError(key: string): string | undefined {
  const error = store.errorOf(key)
  return error === undefined ? undefined : issueText(key, error, t)
}

const sharePath = computed(() =>
  store.shareToken === null ? null : localePath(`/play/${encodeURIComponent(store.shareToken)}`),
)

function onDiagonalsChange(event: Event): void {
  store.setAllowDiagonals((event.target as HTMLInputElement).checked)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  if (patch.showAnswers !== undefined) store.activity.showAnswers = patch.showAnswers
  if (patch.gradingScale !== undefined) store.activity.gradingScale = patch.gradingScale
  if (patch.customGradingScale !== undefined) store.activity.customGradingScale = patch.customGradingScale
  if (patch.timer !== undefined) store.activity.timer = patch.timer
  if (patch.hiddenFromLibrary !== undefined) store.activity.hiddenFromLibrary = patch.hiddenFromLibrary
  if (patch.introTheme !== undefined) store.activity.introTheme = patch.introTheme
}

function onInlineGenerated(result: AiGenerateResponse): void {
  if (result.kind !== WORD_SEARCH_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, words: result.words })
}

async function addWord(): Promise<void> {
  store.addWord()
  await nextTick()
  const idx = store.activity.words.length - 1
  const input = form.value?.querySelector<HTMLInputElement>(`#ws-word-${idx}`)
  input?.focus()
}

async function copyShareLink(): Promise<void> {
  if (store.shareToken === null) return
  try {
    await navigator.clipboard.writeText(playUrl(store.shareToken))
    copyMessage.value = t('teacher.wordSearchEditor.linkCopied')
  } catch {
    copyMessage.value = t('teacher.wordSearchEditor.copyFailed')
  }
}

let isHandingOver = false

async function submit(): Promise<void> {
  if (layoutTimer !== null) {
    clearTimeout(layoutTimer)
    layoutTimer = null
  }
  const isSettingsValid = settings.value?.validate() ?? true
  const saved = isSettingsValid ? await store.save() : false
  if (!saved) {
    await nextTick()
    const invalidNodes = form.value?.querySelectorAll<HTMLElement>('[aria-invalid="true"]')
    if (invalidNodes) {
      for (const element of invalidNodes) {
        if (element.closest('[data-ai-inline]') === null) {
          element.focus()
          element.scrollIntoView({ block: 'center' })
          break
        }
      }
    }
    return
  }
  if (!props.wordSearchId && store.id !== null) {
    store.handoverId = store.id
    isHandingOver = true
    try {
      await navigateTo(localePath(TEACHER_PATHS.wordsearch.edit(store.id)), { replace: true })
    } catch (error) {
      isHandingOver = false
      store.handoverId = null
      throw error
    }
  }
}

function retryLoad(): void {
  if (props.wordSearchId) void store.load(props.wordSearchId)
}

let resolveLeave: ((allow: boolean) => void) | null = null

function answerLeave(allow: boolean): void {
  isLeaveOpen.value = false
  const finish = resolveLeave
  resolveLeave = null
  finish?.(allow)
}

watch(isLeaveOpen, (open) => {
  if (!open && resolveLeave !== null) answerLeave(false)
})

onBeforeRouteLeave((to) => {
  if (!store.isDirty) return true
  if (store.handoverId !== null && to.path.endsWith(`/${store.handoverId}`)) return true
  isLeaveOpen.value = true
  return new Promise<boolean>((resolve) => {
    resolveLeave = resolve
  })
})

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!store.isDirty) return
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  if (props.wordSearchId) {
    if (store.handoverId === props.wordSearchId && store.id === props.wordSearchId) {
      store.handoverId = null
      return
    }
    store.reset()
    void store.load(props.wordSearchId)
    return
  }
  if (store.id !== null) {
    store.reset()
    return
  }
  store.recomputeLayout(false)
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  if (layoutTimer !== null) clearTimeout(layoutTimer)
  if (resolveLeave !== null) answerLeave(false)
  if (!isHandingOver) store.reset()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.ws-editor {
  width: 100%;
}

.ws-editor__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 40px 16px;
  text-align: center;
  color: var(--color-text-muted);
}

.ws-editor__back,
.ws-editor__retry {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 20px;
  border: 2px solid var(--color-blue);
  border-radius: 999px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.ws-editor__form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ws-editor__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 22px;
  line-height: 1.2;

  @include tablet {
    font-size: 28px;
  }
}

.ws-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px solid var(--color-green);
  border-radius: 16px;
  background: rgb(var(--rgb-green) / 0.1);
}

.ws-editor__saved-title {
  margin: 0;
  font-weight: 700;
}

.ws-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ws-editor__saved-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  padding: 8px 14px;
  border: 2px solid var(--color-blue);
  border-radius: 999px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;

  &--primary {
    background: var(--color-blue);
    color: var(--color-white);
  }
}

.ws-editor__copy-status {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-green-dark);
}

.ws-editor__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ws-editor__label {
  font-size: 14px;
  font-weight: 700;
}

.ws-editor__input {
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  border: 2px solid rgb(var(--rgb-night) / 0.16);
  border-radius: 12px;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: 16px;

  &:focus {
    outline: 3px solid rgb(var(--rgb-blue) / 0.3);
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.ws-editor__hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.4;
}

.ws-editor__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}

.ws-editor__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1.5px solid rgb(var(--rgb-night) / 0.12);
  border-radius: 14px;
  background: var(--color-white);
}

.ws-editor__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ws-editor__card-num {
  font-size: 14px;
  font-weight: 700;
}

.ws-editor__remove {
  min-height: 36px;
  padding: 4px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--color-orange-dark);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.ws-editor__add {
  min-height: 46px;
  padding: 10px 16px;
  border: 2px dashed var(--color-blue);
  border-radius: 14px;
  background: rgb(var(--rgb-blue) / 0.04);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.ws-editor__limit {
  margin: -8px 0 0;
  color: var(--color-text-muted);
  font-size: 13px;
}

.ws-editor__option {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border: 1.5px solid rgb(var(--rgb-night) / 0.12);
  border-radius: 14px;
  background: var(--color-white);
}

.ws-editor__toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  cursor: pointer;
}

.ws-editor__checkbox {
  width: 20px;
  height: 20px;
  accent-color: var(--color-blue);
  cursor: pointer;
}

.ws-editor__toggle-label {
  font-size: 15px;
  font-weight: 700;
}

.ws-editor__option-hint {
  margin: 0;
  padding-left: 30px;
  color: var(--color-text-muted);
  font-size: 13px;
  line-height: 1.4;
}

.ws-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include desktop {
    gap: 0;
  }
}

.ws-editor__settings-title {
  @include editor-settings-title;
}

.ws-editor__field-error,
.ws-editor__error-text {
  margin: 0;
  color: var(--color-orange-dark);
  font-size: 13px;
  font-weight: 600;
}

.ws-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 13px;
  text-align: center;
}

.ws-editor__actions {
  display: flex;
  flex-direction: column;

  @include tablet {
    align-items: center;
  }

  @include desktop {
    align-items: stretch;
  }
}

.ws-editor__save {
  @include editor-save-button;
}
</style>
