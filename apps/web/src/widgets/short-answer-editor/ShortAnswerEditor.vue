<template>
  <div class="short-answer-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.shortAnswerEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="short-answer-editor__problem">
      <p role="alert">{{ t('teacher.shortAnswerEditor.notFound') }}</p>
      <NuxtLink class="short-answer-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.shortAnswerEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="short-answer-editor__problem">
      <p role="alert">{{ t('teacher.shortAnswerEditor.loadError') }}</p>
      <button class="short-answer-editor__soft-button" type="button" @click="start">
        {{ t('teacher.shortAnswerEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="short-answer-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="shortanswer" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="short-answer-editor__saved">
              <p class="short-answer-editor__saved-title">{{ t('teacher.shortAnswerEditor.saved') }}</p>
              <p class="short-answer-editor__saved-hint">{{ t('teacher.shortAnswerEditor.savedHint') }}</p>
              <div class="short-answer-editor__saved-actions">
                <button class="short-answer-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="short-answer-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="short-answer-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.shortAnswerEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="short-answer-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="short-answer-editor__meta-field">
            <label class="short-answer-editor__label" for="short-answer-title">
              {{ t('teacher.shortAnswerEditor.titleLabel') }}
            </label>
            <input
              id="short-answer-title"
              v-model="store.activity.title"
              class="short-answer-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.shortAnswerEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'short-answer-title-error' : undefined"
            >
            <p v-if="titleError" id="short-answer-title-error" class="short-answer-editor__field-error" role="alert">
              {{ titleError }}
            </p>
          </div>

          <div class="short-answer-editor__meta-field">
            <GroupSelect
              class="short-answer-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="short-answer-editor__field-error" role="alert">
              {{ groupError }}
            </p>
          </div>
        </template>

        <template #main>
          <div class="short-answer-editor__section-head">
            <h2 id="short-answer-questions-heading" class="short-answer-editor__section-title">
              {{ t('teacher.shortAnswerEditor.questionsHeading') }}
            </h2>
            <p class="short-answer-editor__counter">
              {{ t('teacher.shortAnswerEditor.questionsCount', { count: store.activity.questions.length, max: MAX_SHORT_ANSWER_QUESTIONS }) }}
            </p>
          </div>
          <p class="short-answer-editor__hint">{{ t('teacher.shortAnswerEditor.questionsHint') }}</p>

          <ol class="short-answer-editor__questions" aria-labelledby="short-answer-questions-heading">
            <li
              v-for="(question, index) in store.activity.questions"
              :key="questionKey(index)"
              class="short-answer-editor__question"
            >
              <div class="short-answer-editor__question-head">
                <span class="short-answer-editor__question-number">
                  {{ t('teacher.shortAnswerEditor.questionLabel', { n: index + 1 }) }}
                </span>
                <div class="short-answer-editor__question-controls">
                  <button
                    class="short-answer-editor__move"
                    type="button"
                    :disabled="index === 0 || isSaving"
                    :aria-label="t('teacher.shortAnswerEditor.moveUp')"
                    @click="store.moveQuestion(index, index - 1)"
                  >
                    ↑
                  </button>
                  <button
                    class="short-answer-editor__move"
                    type="button"
                    :disabled="index === store.activity.questions.length - 1 || isSaving"
                    :aria-label="t('teacher.shortAnswerEditor.moveDown')"
                    @click="store.moveQuestion(index, index + 1)"
                  >
                    ↓
                  </button>
                  <button
                    class="short-answer-editor__remove"
                    type="button"
                    :disabled="!store.canRemoveQuestion || isSaving"
                    @click="store.removeQuestion(index)"
                  >
                    {{ t('teacher.shortAnswerEditor.removeQuestion') }}
                  </button>
                </div>
              </div>

              <label class="short-answer-editor__sub-label" :for="`short-answer-text-${index}`">
                {{ t('teacher.shortAnswerEditor.questionTextLabel') }}
              </label>
              <textarea
                :id="`short-answer-text-${index}`"
                v-model="question.text"
                class="short-answer-editor__textarea"
                rows="2"
                :maxlength="SHORT_ANSWER_QUESTION_MAX_LENGTH"
                :placeholder="t('teacher.shortAnswerEditor.questionTextPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`questions.${index}.text`) !== undefined"
                :aria-describedby="fieldError(`questions.${index}.text`) ? `short-answer-text-${index}-error` : undefined"
              />
              <p
                v-if="fieldError(`questions.${index}.text`)"
                :id="`short-answer-text-${index}-error`"
                class="short-answer-editor__field-error"
                role="alert"
              >
                {{ fieldError(`questions.${index}.text`) }}
              </p>

              <ImageField
                class="short-answer-editor__image-field"
                variant="question"
                :image-url="store.questionImageUrl(index)"
                :source-file="store.questionImageSource(index)"
                :label="t('teacher.shortAnswerEditor.questionImageLabel', { n: index + 1 })"
                :disabled="isSaving"
                :upload="uploadQuestionImage"
                @change="(image, source) => store.setQuestionImage(index, image, source)"
              />
              <p
                v-if="fieldError(`questions.${index}.imageId`)"
                class="short-answer-editor__field-error"
                role="alert"
              >
                {{ fieldError(`questions.${index}.imageId`) }}
              </p>

              <label class="short-answer-editor__sub-label" :for="`short-answer-main-${index}`">
                {{ t('teacher.shortAnswerEditor.answerLabel') }}
              </label>
              <input
                :id="`short-answer-main-${index}`"
                v-model="question.answers[0]"
                class="short-answer-editor__input"
                type="text"
                :maxlength="SHORT_ANSWER_TEXT_MAX_LENGTH"
                :placeholder="t('teacher.shortAnswerEditor.answerPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`questions.${index}.answers.0`) !== undefined"
                :aria-describedby="fieldError(`questions.${index}.answers.0`) ? `short-answer-main-${index}-error` : undefined"
              >
              <p
                v-if="fieldError(`questions.${index}.answers.0`)"
                :id="`short-answer-main-${index}-error`"
                class="short-answer-editor__field-error"
                role="alert"
              >
                {{ fieldError(`questions.${index}.answers.0`) }}
              </p>

              <div v-if="question.answers.length > 1" class="short-answer-editor__synonym">
                <div class="short-answer-editor__synonym-head">
                  <label class="short-answer-editor__sub-label" :for="`short-answer-synonym-${index}`">
                    {{ t('teacher.shortAnswerEditor.synonymLabel') }}
                  </label>
                  <button
                    class="short-answer-editor__synonym-remove"
                    type="button"
                    :disabled="isSaving"
                    @click="store.removeSynonym(index)"
                  >
                    {{ t('teacher.shortAnswerEditor.removeSynonym') }}
                  </button>
                </div>
                <input
                  :id="`short-answer-synonym-${index}`"
                  v-model="question.answers[1]"
                  class="short-answer-editor__input"
                  type="text"
                  :maxlength="SHORT_ANSWER_TEXT_MAX_LENGTH"
                  :placeholder="t('teacher.shortAnswerEditor.synonymPlaceholder')"
                  :disabled="isSaving"
                  :aria-invalid="fieldError(`questions.${index}.answers.1`) !== undefined"
                  :aria-describedby="fieldError(`questions.${index}.answers.1`) ? `short-answer-synonym-${index}-error` : undefined"
                >
                <p
                  v-if="fieldError(`questions.${index}.answers.1`)"
                  :id="`short-answer-synonym-${index}-error`"
                  class="short-answer-editor__field-error"
                  role="alert"
                >
                  {{ fieldError(`questions.${index}.answers.1`) }}
                </p>
              </div>

              <button
                v-else
                class="short-answer-editor__add-synonym"
                type="button"
                :disabled="isSaving"
                @click="addSynonym(index)"
              >
                {{ t('teacher.shortAnswerEditor.addSynonym') }}
              </button>
            </li>
          </ol>

          <p v-if="questionsError" class="short-answer-editor__field-error" role="alert">{{ questionsError }}</p>

          <button
            class="short-answer-editor__add"
            type="button"
            :disabled="!store.canAddQuestion || isSaving"
            @click="addQuestion"
          >
            {{ t('teacher.shortAnswerEditor.addQuestion') }}
          </button>
          <p v-if="!store.canAddQuestion" class="short-answer-editor__limit">
            {{ t('teacher.shortAnswerEditor.maxReached', { max: MAX_SHORT_ANSWER_QUESTIONS }) }}
          </p>

          <AiInlineGenerator
            kind="shortanswer"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            :max-count="AI_SHORT_ANSWER_MAX_QUESTIONS"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="short-answer-editor__settings-section" aria-labelledby="short-answer-settings-heading">
            <h2 id="short-answer-settings-heading" class="short-answer-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="shortanswer"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="short-answer-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="short-answer-editor__unsaved">
            {{ t('teacher.shortAnswerEditor.unsaved') }}
          </p>
          <div class="short-answer-editor__actions">
            <button class="short-answer-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.shortAnswerEditor.saving') : t('teacher.shortAnswerEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.shortAnswerEditor.leaveDialog.title')"
      :text="t('teacher.shortAnswerEditor.leaveDialog.text')"
      :confirm-label="t('teacher.shortAnswerEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.shortAnswerEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  AI_SHORT_ANSWER_MAX_QUESTIONS,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_SHORT_ANSWER_QUESTIONS,
  QUIZ_TITLE_MAX_LENGTH,
  SHORT_ANSWER_ACTIVITY,
  SHORT_ANSWER_QUESTION_MAX_LENGTH,
  SHORT_ANSWER_TEXT_MAX_LENGTH,
  type AiGenerateResponse,
} from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, onBeforeRouteLeave, useI18n, useLocalePath } from '#imports'
import { imageApi, playUrl, type UploadedImage } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { AiInlineGenerator } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { ImageField } from '@/features/image-field'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace } from '@/shared/editor'
import { issueText } from './shortAnswerErrors'
import { useShortAnswerEditorStore } from './store'

const props = defineProps<{
  shortAnswerId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useShortAnswerEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const questionsError = computed(() => fieldError('questions'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.shortAnswerEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'imageUnavailable') return t('teacher.quizEditor.imageUnavailable')
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.shortAnswerEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidQuestions.length === 0) return t('teacher.shortAnswerEditor.invalid')
  return t('teacher.shortAnswerEditor.invalidQuestions', { questions: store.invalidQuestions.join(', ') })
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

function uploadQuestionImage(file: File): Promise<UploadedImage> {
  return authorizedRequest((accessToken) => imageApi.upload(file, accessToken))
}

function fieldError(key: string): string | undefined {
  const error = store.errorOf(key)
  return error === undefined ? undefined : issueText(key, error, t)
}

const questionKeys = new WeakMap<object, number>()
let nextQuestionKey = 0

function questionKey(index: number): number {
  const question = store.activity.questions[index]
  if (question === undefined) return -1
  const raw = toRaw(question)
  const known = questionKeys.get(raw)
  if (known !== undefined) return known
  questionKeys.set(raw, nextQuestionKey)
  return nextQuestionKey++
}

async function addQuestion(): Promise<void> {
  store.addQuestion()
  await nextTick()
  form.value?.querySelector<HTMLTextAreaElement>(`#short-answer-text-${store.activity.questions.length - 1}`)?.focus()
}

async function addSynonym(index: number): Promise<void> {
  store.addSynonym(index)
  await nextTick()
  form.value?.querySelector<HTMLInputElement>(`#short-answer-synonym-${index}`)?.focus()
}

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== SHORT_ANSWER_ACTIVITY) return
  store.applyInlineGenerated({
    title: result.title,
    questions: result.questions,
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
  if (props.shortAnswerId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.shortAnswerId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.shortAnswerId)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  if (patch.showAnswers !== undefined) store.activity.showAnswers = patch.showAnswers
  if (patch.shuffleQuestions !== undefined) store.activity.shuffleQuestions = patch.shuffleQuestions
  if (patch.gradingScale !== undefined) store.activity.gradingScale = patch.gradingScale
  if (patch.customGradingScale !== undefined) store.activity.customGradingScale = patch.customGradingScale
  if (patch.timer !== undefined) store.activity.timer = patch.timer
  if (patch.hiddenFromLibrary !== undefined) store.activity.hiddenFromLibrary = patch.hiddenFromLibrary
  if (patch.introTheme !== undefined) store.activity.introTheme = patch.introTheme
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
      await navigateTo(localePath(TEACHER_PATHS.shortanswer.edit(store.id)), { replace: true })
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

.short-answer-editor__loading {
  margin: 24px 0;
  color: var(--color-text-muted);
  font-size: 16px;
}

.short-answer-editor__problem {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  padding: 20px;
  border-radius: 22px;
  @include card-surface;

  p {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
  }
}

.short-answer-editor__soft-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.short-answer-editor__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.short-answer-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 8px;
  padding: 18px;
  border: 1px solid rgb(var(--rgb-green) / 0.35);
  border-radius: 22px;
  background: rgb(var(--rgb-green) / 0.1);
}

.short-answer-editor__saved-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.short-answer-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.45;
}

.short-answer-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.short-answer-editor__saved-copy,
.short-answer-editor__saved-try,
.short-answer-editor__saved-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.short-answer-editor__saved-copy {
  background: var(--color-blue);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.short-answer-editor__saved-try,
.short-answer-editor__saved-link {
  background: var(--color-white);
  color: var(--color-blue-dark);
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
}

.short-answer-editor__saved-copy-status {
  min-height: 1.3em;
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.short-answer-editor__label {
  font-size: 16px;
  font-weight: 700;
}

.short-answer-editor__title-input,
.short-answer-editor__input,
.short-answer-editor__textarea {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.26);
  border-radius: 14px;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: 16px;

  &:focus {
    outline: 3px solid rgb(var(--rgb-blue) / 0.24);
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.short-answer-editor__textarea {
  min-height: 76px;
  resize: vertical;
  line-height: 1.45;
}

.short-answer-editor__group-select {
  margin-top: 0;
}

.short-answer-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.short-answer-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
}

.short-answer-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.short-answer-editor__hint {
  margin: -4px 0 4px;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.45;
}

.short-answer-editor__questions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.short-answer-editor__question {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 20px;
  @include card-surface;
}

.short-answer-editor__question-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.short-answer-editor__question-number {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-blue-dark);
}

.short-answer-editor__question-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.short-answer-editor__move {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid rgb(var(--rgb-blue) / 0.24);
  border-radius: 12px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.short-answer-editor__remove {
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.short-answer-editor__sub-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.short-answer-editor__image-field {
  margin-top: 2px;
}

.short-answer-editor__synonym {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}

.short-answer-editor__synonym-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.short-answer-editor__synonym-remove {
  min-height: 44px;
  padding: 0 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.short-answer-editor__add-synonym {
  align-self: flex-start;
  min-height: 44px;
  padding: 0 14px;
  border: 1px dashed rgb(var(--rgb-blue) / 0.4);
  border-radius: 12px;
  background: rgb(var(--rgb-blue) / 0.05);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.short-answer-editor__add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0 20px;
  border: 2px dashed rgb(var(--rgb-blue) / 0.45);
  border-radius: 16px;
  background: rgb(var(--rgb-blue) / 0.06);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.short-answer-editor__limit {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.short-answer-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;

  @include desktop {
    gap: 0;
    margin-top: 0;
  }
}

.short-answer-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.short-answer-editor__settings-title {
  @include editor-settings-title;
}

.short-answer-editor__field-error,
.short-answer-editor__error-text {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  color: var(--color-text);
  font-size: 14px;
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
    font-size: 12px;
    font-weight: 700;
  }
}

.short-answer-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.short-answer-editor__actions {
  display: flex;
  justify-content: center;
}

.short-answer-editor__save {
  @include editor-save-button;
}
</style>
