<template>
  <div class="missing-letters-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.missingLettersEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="missing-letters-editor__problem">
      <p role="alert">{{ t('teacher.missingLettersEditor.notFound') }}</p>
      <NuxtLink class="missing-letters-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.missingLettersEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="missing-letters-editor__problem">
      <p role="alert">{{ t('teacher.missingLettersEditor.loadError') }}</p>
      <button class="missing-letters-editor__soft-button" type="button" @click="start">
        {{ t('teacher.missingLettersEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="missing-letters-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="missingletters" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="missing-letters-editor__saved">
              <p class="missing-letters-editor__saved-title">{{ t('teacher.missingLettersEditor.saved') }}</p>
              <p class="missing-letters-editor__saved-hint">{{ t('teacher.missingLettersEditor.savedHint') }}</p>
              <div class="missing-letters-editor__saved-actions">
                <button class="missing-letters-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="missing-letters-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="missing-letters-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.missingLettersEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="missing-letters-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="missing-letters-editor__meta-field">
            <label class="missing-letters-editor__label" for="missing-letters-title">
              {{ t('teacher.missingLettersEditor.titleLabel') }}
            </label>
            <input
              id="missing-letters-title"
              v-model="store.activity.title"
              class="missing-letters-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.missingLettersEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'missing-letters-title-error' : undefined"
            >
            <p
              v-if="titleError"
              id="missing-letters-title-error"
              class="missing-letters-editor__field-error"
              role="alert"
            >
              {{ titleError }}
            </p>
          </div>

          <div class="missing-letters-editor__meta-field">
            <GroupSelect
              class="missing-letters-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="missing-letters-editor__field-error" role="alert">
              {{ groupError }}
            </p>
          </div>
        </template>

        <template #main>
          <fieldset class="missing-letters-editor__format" :disabled="isSaving">
            <legend class="missing-letters-editor__format-legend">
              {{ t('teacher.missingLettersEditor.formatLabel') }}
            </legend>
            <div class="missing-letters-editor__segments">
              <label v-for="option in MISSING_LETTERS_FORMATS" :key="option" class="missing-letters-editor__segment">
                <input
                  class="missing-letters-editor__segment-input"
                  type="radio"
                  name="missing-letters-format"
                  :value="option"
                  :checked="store.format === option"
                  :disabled="isSaving"
                  @change="store.setFormat(option)"
                >
                <span class="missing-letters-editor__segment-label">
                  {{ t(`teacher.missingLettersEditor.formats.${option}`) }}
                </span>
              </label>
            </div>
            <p class="missing-letters-editor__hint">
              {{ t(`teacher.missingLettersEditor.formatHints.${store.format}`) }}
            </p>
          </fieldset>

          <EditorCheatSheet kind="missingletters" :title="t('teacher.missingLettersEditor.guideTitle')">
            <ol class="missing-letters-editor__guide-steps">
              <li>{{ t(`teacher.missingLettersEditor.guide.${store.format}.step1`) }}</li>
              <li>{{ t(`teacher.missingLettersEditor.guide.${store.format}.step2`) }}</li>
              <li>
                {{
                  store.answerMode === 'choices'
                    ? t('teacher.missingLettersEditor.guide.step3Choices')
                    : t('teacher.missingLettersEditor.guide.step3Keyboard')
                }}
              </li>
            </ol>
          </EditorCheatSheet>

          <template v-if="store.activity.content.format === 'words'">
            <div class="missing-letters-editor__section-head">
              <h2 id="missing-letters-words-heading" class="missing-letters-editor__section-title">
                {{ t('teacher.missingLettersEditor.wordsHeading') }}
              </h2>
              <p class="missing-letters-editor__counter">
                {{
                  t('teacher.missingLettersEditor.wordsCount', {
                    count: store.activity.content.items.length,
                    max: MAX_MISSING_LETTERS_WORDS,
                  })
                }}
              </p>
            </div>
            <p class="missing-letters-editor__hint">
              {{
                t('teacher.missingLettersEditor.wordsHint', {
                  gaps: store.totalGaps,
                  maxGaps: MAX_MISSING_LETTERS_TOTAL_GAPS,
                })
              }}
            </p>

            <ol class="missing-letters-editor__words" aria-labelledby="missing-letters-words-heading">
              <WordCardEditor
                v-for="(item, index) in store.activity.content.items"
                :key="wordKey(index)"
                :item="item"
                :index="index"
                :total-words="store.activity.content.items.length"
                :can-remove="store.canRemoveWord"
                :answer-mode="store.answerMode"
                :max-total-allowed="MAX_MISSING_LETTERS_TOTAL_GAPS - store.totalGaps + item.gaps.length"
                :image-url="store.wordImageUrl(index)"
                :source-file="store.wordImageSource(index)"
                :disabled="isSaving"
                :upload="uploadWordImage"
                :error-of="fieldError"
                @move-up="store.moveWord(index, index - 1)"
                @move-down="store.moveWord(index, index + 1)"
                @remove="store.removeWord(index)"
                @update-word="store.setWordText(index, $event)"
                @update-hint="item.hint = $event"
                @update-gaps="store.setWordGaps(index, $event)"
                @update-distractor="(gapIndex, dIndex, val) => store.setGapDistractor(index, gapIndex, dIndex, val)"
                @add-distractor="store.addGapDistractor(index, $event)"
                @remove-distractor="(gapIndex, dIndex) => store.removeGapDistractor(index, gapIndex, dIndex)"
                @auto-fill="store.autoFillDistractors(index, $event)"
                @change-image="(image, source) => store.setWordImage(index, image, source)"
              />
            </ol>

            <p v-if="itemsError" class="missing-letters-editor__field-error" role="alert">{{ itemsError }}</p>

            <button
              class="missing-letters-editor__add"
              type="button"
              :disabled="!store.canAddWord || isSaving"
              @click="addWord"
            >
              {{ t('teacher.missingLettersEditor.addWord') }}
            </button>
            <p v-if="!store.canAddWord" class="missing-letters-editor__limit">
              {{ t('teacher.missingLettersEditor.maxWordsReached', { max: MAX_MISSING_LETTERS_WORDS }) }}
            </p>
          </template>

          <template v-else>
            <div class="missing-letters-editor__section-head">
              <h2 id="missing-letters-text-heading" class="missing-letters-editor__section-title">
                {{ t('teacher.missingLettersEditor.textHeading') }}
              </h2>
              <p class="missing-letters-editor__counter">
                {{
                  t('teacher.missingLettersEditor.gapsCount', {
                    count: store.activity.content.gaps.length,
                    max: MAX_MISSING_LETTERS_TEXT_GAPS,
                  })
                }}
              </p>
            </div>
            <p class="missing-letters-editor__hint">{{ t('teacher.missingLettersEditor.textHint') }}</p>

            <div class="missing-letters-editor__text-card">
              <label class="missing-letters-editor__sub-label" for="missing-letters-body">
                {{ t('teacher.missingLettersEditor.textFieldLabel') }}
              </label>
              <textarea
                id="missing-letters-body"
                :value="store.activity.content.text"
                class="missing-letters-editor__textarea"
                rows="5"
                :maxlength="MAX_MISSING_LETTERS_TEXT_LENGTH"
                :placeholder="t('teacher.missingLettersEditor.textPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError('content.text') !== undefined"
                :aria-describedby="fieldError('content.text') ? 'missing-letters-body-error' : undefined"
                @input="store.setTextBody(($event.target as HTMLTextAreaElement).value)"
              />
              <p
                v-if="fieldError('content.text')"
                id="missing-letters-body-error"
                class="missing-letters-editor__field-error"
                role="alert"
              >
                {{ fieldError('content.text') }}
              </p>

              <LetterGapPicker
                v-if="hasTextLetters"
                :text="store.activity.content.text"
                :gaps="store.activity.content.gaps"
                :max-gaps="MAX_MISSING_LETTERS_TEXT_GAPS"
                :label="t('teacher.missingLettersEditor.tapLettersTextHint')"
                :disabled="isSaving"
                multiline
                @update:gaps="store.setTextGaps($event)"
              />
              <p v-if="fieldError('content.gaps')" class="missing-letters-editor__field-error" role="alert">
                {{ fieldError('content.gaps') }}
              </p>

              <GapChoicesEditor
                v-if="store.answerMode === 'choices' && store.activity.content.gaps.length > 0"
                :text="store.activity.content.text"
                :gaps="store.activity.content.gaps"
                id-prefix="ml-text"
                error-base-path="content.gaps"
                :error-of="fieldError"
                :disabled="isSaving"
                show-context
                @update-distractor="(gapIndex, dIndex, val) => store.setGapDistractor('text', gapIndex, dIndex, val)"
                @add-distractor="store.addGapDistractor('text', $event)"
                @remove-distractor="(gapIndex, dIndex) => store.removeGapDistractor('text', gapIndex, dIndex)"
                @auto-fill="store.autoFillDistractors('text', $event)"
              />
            </div>
          </template>

          <AiInlineGenerator
            kind="missingletters"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            :missing-letters-format="store.format"
            :missing-letters-answer-mode="store.answerMode"
            :max-count="MAX_MISSING_LETTERS_WORDS"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="missing-letters-editor__settings-section" aria-labelledby="missing-letters-settings-heading">
            <h2 id="missing-letters-settings-heading" class="missing-letters-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>

            <div class="missing-letters-editor__mode-card">
              <fieldset class="missing-letters-editor__mode-fieldset" :disabled="isSaving">
                <legend class="missing-letters-editor__mode-legend">
                  {{ t('teacher.missingLettersSettings.answerModeLabel') }}
                </legend>
                <div class="missing-letters-editor__segments">
                  <label
                    v-for="mode in MISSING_LETTERS_ANSWER_MODES"
                    :key="mode"
                    class="missing-letters-editor__segment"
                  >
                    <input
                      class="missing-letters-editor__segment-input"
                      type="radio"
                      name="missing-letters-answer-mode"
                      :value="mode"
                      :checked="store.answerMode === mode"
                      :disabled="isSaving"
                      @change="store.setAnswerMode(mode)"
                    >
                    <span class="missing-letters-editor__segment-label">
                      {{ t(`teacher.missingLettersSettings.answerModes.${mode}`) }}
                    </span>
                  </label>
                </div>
              </fieldset>
              <p class="missing-letters-editor__mode-hint">
                {{ t(`teacher.missingLettersSettings.answerModeHints.${store.answerMode}`) }}
              </p>
            </div>

            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="missingletters"
              :show-shuffle="store.format === 'words'"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="missing-letters-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="missing-letters-editor__unsaved">
            {{ t('teacher.missingLettersEditor.unsaved') }}
          </p>
          <div class="missing-letters-editor__actions">
            <span v-if="isUploading" role="status">{{ t('teacher.quizEditor.image.uploading') }}</span>
            <button class="missing-letters-editor__save" type="submit" :disabled="isSaving || isUploading">
              {{ isSaving ? t('teacher.missingLettersEditor.saving') : t('teacher.missingLettersEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.missingLettersEditor.leaveDialog.title')"
      :text="t('teacher.missingLettersEditor.leaveDialog.text')"
      :confirm-label="t('teacher.missingLettersEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.missingLettersEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import { isLetterChar, toCodePoints } from '@nataskium/shared/missing-letters'
import {
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_MISSING_LETTERS_TEXT_GAPS,
  MAX_MISSING_LETTERS_TEXT_LENGTH,
  MAX_MISSING_LETTERS_TOTAL_GAPS,
  MAX_MISSING_LETTERS_WORDS,
  MISSING_LETTERS_ACTIVITY,
  MISSING_LETTERS_ANSWER_MODES,
  MISSING_LETTERS_FORMATS,
  QUIZ_TITLE_MAX_LENGTH,
  type AiGenerateResponse,
} from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useI18n, useLocalePath } from '#imports'
import { imageApi, playUrl, type UploadedImage } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { AiInlineGenerator } from '@/features/ai-activity-form'
import { authorizedRequest, useSessionDraft } from '@/features/auth'
import { provideImageUploads } from '@/features/image-field'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace, onBeforeEditorLeave } from '@/shared/editor'
import GapChoicesEditor from './components/GapChoicesEditor.vue'
import LetterGapPicker from './components/LetterGapPicker.vue'
import WordCardEditor from './components/WordCardEditor.vue'
import { issueText } from './missingLettersErrors'
import { useMissingLettersEditorStore } from './store'

const props = defineProps<{
  missingLettersId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useMissingLettersEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const isUploading = provideImageUploads()
const hasPendingChanges = computed(() => store.isDirty || isUploading.value)
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const itemsError = computed(() => fieldError('content.items'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !hasPendingChanges.value)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const hasTextLetters = computed(() => {
  if (store.activity.content.format !== 'text') return false
  return toCodePoints(store.activity.content.text).filter(isLetterChar).length >= 2
})

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') {
    return t('teacher.missingLettersEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  }
  if (store.saveStatus === 'imageUnavailable') return t('teacher.quizEditor.imageUnavailable')
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.missingLettersEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.format === 'words' && store.invalidWords.length > 0) {
    return t('teacher.missingLettersEditor.invalidWords', { words: store.invalidWords.join(', ') })
  }
  return t('teacher.missingLettersEditor.invalid')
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

function uploadWordImage(file: File, signal?: AbortSignal): Promise<UploadedImage> {
  return authorizedRequest((accessToken) => imageApi.upload(file, accessToken, signal))
}

function fieldError(key: string): string | undefined {
  const error = store.errorOf(key)
  return error === undefined ? undefined : issueText(key, error, t)
}

const wordKeys = new WeakMap<object, number>()
let nextWordKey = 0

function wordKey(index: number): number {
  if (store.activity.content.format !== 'words') return -1
  const item = store.activity.content.items[index]
  if (item === undefined) return -1
  const raw = toRaw(item)
  const known = wordKeys.get(raw)
  if (known !== undefined) return known
  wordKeys.set(raw, nextWordKey)
  return nextWordKey++
}

async function addWord(): Promise<void> {
  store.addWord()
  await nextTick()
  if (store.activity.content.format !== 'words') return
  const lastIndex = store.activity.content.items.length - 1
  form.value?.querySelector<HTMLInputElement>(`#missing-letters-word-${lastIndex}`)?.focus()
}

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== MISSING_LETTERS_ACTIVITY) return
  store.applyInlineGenerated({
    title: result.title,
    content: result.content,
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
  if (props.missingLettersId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.missingLettersId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.missingLettersId)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  if (patch.showAnswers !== undefined) store.activity.showAnswers = patch.showAnswers
  if (patch.shuffleQuestions !== undefined) {
    store.activity.shuffleQuestions = store.format === 'words' ? patch.shuffleQuestions : false
  }
  if (patch.gradingScale !== undefined) store.activity.gradingScale = patch.gradingScale
  if (patch.customGradingScale !== undefined) store.activity.customGradingScale = patch.customGradingScale
  if (patch.timer !== undefined) store.activity.timer = patch.timer
  if (patch.hiddenFromLibrary !== undefined) store.activity.hiddenFromLibrary = patch.hiddenFromLibrary
  if (patch.introTheme !== undefined) store.activity.introTheme = patch.introTheme
}

async function save(): Promise<boolean> {
  if (isUploading.value) return false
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
      await navigateTo(localePath(TEACHER_PATHS.missingletters.edit(store.id)), { replace: true })
    } finally {
      store.handoverId = null
      isHandingOver = false
    }
  }
  return true
}

const previewPath = computed(() =>
  store.shareToken === null ? '' : localePath(`/play/${encodeURIComponent(store.shareToken)}`),
)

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
  if (hasPendingChanges.value) event.preventDefault()
}

let resolveLeave: ((canLeave: boolean) => void) | null = null

function answerLeave(canLeave: boolean): void {
  resolveLeave?.(canLeave)
  resolveLeave = null
}

watch(isLeaveOpen, (isOpen) => {
  if (!isOpen) answerLeave(false)
})

useSessionDraft(() => hasPendingChanges.value)

onBeforeEditorLeave((to) => {
  if (!hasPendingChanges.value) return true
  if (!isUploading.value && store.handoverId !== null && to.path.endsWith(`/${store.handoverId}`)) return true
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

.missing-letters-editor__problem {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  padding: 20px;
  border-radius: var(--radius-l);
  @include card-surface;

  p {
    margin: 0;
    font-size: var(--text-m);
    font-weight: 500;
  }
}

.missing-letters-editor__soft-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.missing-letters-editor__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.missing-letters-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 8px;
  padding: 18px;
  border: 1px solid rgb(var(--rgb-green) / 0.35);
  border-radius: var(--radius-l);
  background: rgb(var(--rgb-green) / 0.1);
}

.missing-letters-editor__saved-title {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 700;
}

.missing-letters-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.missing-letters-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.missing-letters-editor__saved-copy,
.missing-letters-editor__saved-try,
.missing-letters-editor__saved-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-pill);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.missing-letters-editor__saved-copy {
  background: var(--color-blue-action);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.missing-letters-editor__saved-try,
.missing-letters-editor__saved-link {
  background: var(--color-white);
  color: var(--color-blue-dark);
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
}

.missing-letters-editor__saved-copy-status {
  min-height: 1.3em;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.missing-letters-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.missing-letters-editor__label {
  font-size: var(--text-m);
  font-weight: 700;
}

.missing-letters-editor__title-input,
.missing-letters-editor__textarea {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.26);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);

  &:focus {
    outline: 3px solid rgb(var(--rgb-blue) / 0.24);
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.missing-letters-editor__textarea {
  min-height: 120px;
  resize: vertical;
  line-height: 1.5;

  @include desktop {
    font-size: var(--text-l);
  }
}

.missing-letters-editor__guide-steps {
  display: grid;
  gap: 5px;
  margin: 0;
  padding-inline-start: 1.4em;
  font-size: var(--text-s);
  line-height: 1.5;
  overflow-wrap: anywhere;

  li::marker {
    color: var(--color-blue-dark);
    font-weight: 750;
  }
}

.missing-letters-editor__group-select {
  margin-top: 0;
}

.missing-letters-editor__format {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 16px;
  border: 0;
  border-radius: var(--radius-l);
  @include card-surface;
}

.missing-letters-editor__format-legend {
  margin-bottom: 6px;
  padding: 0;
  font-size: var(--text-m);
  font-weight: 700;
}

.missing-letters-editor__segments {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.missing-letters-editor__segment {
  position: relative;
  display: flex;
}

.missing-letters-editor__segment-input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;

  &:disabled {
    cursor: progress;
  }
}

.missing-letters-editor__segment-label {
  min-width: 0;
  overflow-wrap: anywhere;
  hyphens: auto;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  padding: 8px 10px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;

  @media (hover: hover) {
    .missing-letters-editor__segment-input:hover:not(:checked, :disabled) + & {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.06);
    }
  }

  .missing-letters-editor__segment-input:checked + & {
    border-color: var(--color-blue);
    background: var(--color-blue-action);
    color: var(--color-white);
  }

  .missing-letters-editor__segment-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  .missing-letters-editor__segment-input:disabled + & {
    opacity: 0.6;
  }
}

.missing-letters-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.missing-letters-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.missing-letters-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.missing-letters-editor__hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.missing-letters-editor__words {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.missing-letters-editor__text-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.missing-letters-editor__sub-label {
  font-size: var(--text-s);
  font-weight: 600;
  color: var(--color-text-muted);
}

.missing-letters-editor__add {
  @include editor-add-button;
}

.missing-letters-editor__limit {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.missing-letters-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;

  @include desktop {
    gap: 0;
    margin-top: 0;
  }
}

.missing-letters-editor__settings-title {
  @include editor-settings-title;
}

.missing-letters-editor__mode-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include desktop {
    padding: 14px 18px;
    border: 0;
    border-bottom: 1px solid rgb(var(--rgb-blue) / 0.12);
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
}

.missing-letters-editor__mode-fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

.missing-letters-editor__mode-legend {
  margin-bottom: 10px;
  padding: 0;
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;

  @include desktop {
    font-size: var(--text-m);
  }
}

.missing-letters-editor__mode-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.missing-letters-editor__field-error,
.missing-letters-editor__error-text {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.4;

  &::before {
    content: '!';
    flex: none;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-size: var(--text-xs);
    font-weight: 700;
  }
}

.missing-letters-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.missing-letters-editor__actions {
  display: flex;
  justify-content: center;
}

.missing-letters-editor__save {
  @include editor-save-button;
}

@media (prefers-reduced-motion: reduce) {
  .missing-letters-editor__segment-label {
    transition: none;
  }
}
</style>
