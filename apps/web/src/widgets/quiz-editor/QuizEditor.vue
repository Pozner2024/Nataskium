<template>
  <div class="quiz-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.quizEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="quiz-editor__not-found">
      <p role="alert">{{ t('teacher.quizEditor.notFound') }}</p>
      <NuxtLink class="quiz-editor__back-link" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.quizEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="quiz-editor__error">
      <p role="alert">{{ t('teacher.quizEditor.loadError') }}</p>
      <button class="quiz-editor__retry" type="button" @click="start">{{ t('teacher.activities.retry') }}</button>
    </div>

    <form v-else ref="form" class="quiz-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="quiz" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="quiz-editor__saved">
              <p class="quiz-editor__saved-title">{{ t('teacher.quizEditor.saved') }}</p>
              <p class="quiz-editor__saved-hint">{{ t('teacher.quizEditor.savedHint') }}</p>
              <div class="quiz-editor__saved-actions">
                <button class="quiz-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="quiz-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="quiz-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.quizEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="quiz-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="quiz-editor__meta-field">
            <label class="quiz-editor__label" for="quiz-title">{{ t('teacher.quizEditor.titleLabel') }}</label>
            <input
              id="quiz-title"
              v-model="store.quiz.title"
              class="quiz-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.quizEditor.titlePlaceholder')"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'quiz-title-error' : undefined"
            >
            <p v-if="titleError" id="quiz-title-error" class="quiz-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="quiz-editor__meta-field">
            <GroupSelect
              class="quiz-editor__group"
              :model-value="store.quiz.group"
              :disabled="store.saveStatus === 'saving'"
              :invalid="groupError !== undefined"
              plain
              @change="store.quiz.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="quiz-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <div class="quiz-editor__questions-head">
            <h2 id="quiz-questions-heading" class="quiz-editor__questions-title">{{ t('teacher.quizEditor.questionsHeading') }}</h2>
            <p class="quiz-editor__questions-count">
              {{ t('teacher.quizEditor.questionsCount', { count: store.quiz.questions.length, max: MAX_QUESTIONS }) }}
            </p>
          </div>
          <ol class="quiz-editor__questions" aria-labelledby="quiz-questions-heading">
            <QuestionCard
              v-for="(question, index) in store.quiz.questions"
              :key="questionKey(question)"
              :index="index"
              :expanded="store.expandedIndex === index"
              @uploading="setImageUploading"
            />
          </ol>
          <p v-if="questionsError" class="quiz-editor__field-error" role="alert">{{ questionsError }}</p>

          <button
            class="quiz-editor__add"
            type="button"
            :disabled="store.quiz.questions.length >= MAX_QUESTIONS"
            @click="store.addQuestion()"
          >
            {{ t('teacher.quizEditor.addQuestion') }}
          </button>

          <AiInlineGenerator
            kind="quiz"
            :disabled="store.saveStatus === 'saving'"
            :run-authorized="authorizedRequest"
            :max-count="remainingQuestionsForAi"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="quiz-editor__settings-section" aria-labelledby="quiz-settings-heading">
            <h2 id="quiz-settings-heading" class="quiz-editor__settings-title">{{ t('teacher.quizEditor.settings.title') }}</h2>
            <ActivitySettings
              ref="settings"
              :settings="store.quiz"
              :disabled="store.saveStatus === 'saving'"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="quiz-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && store.saveStatus !== 'saving'" class="quiz-editor__unsaved">{{ t('teacher.quizEditor.unsaved') }}</p>
          <div class="quiz-editor__actions">
            <span v-if="imageUploads.size > 0" role="status">{{ t('teacher.quizEditor.image.uploading') }}</span>
            <button class="quiz-editor__save" type="submit" :disabled="store.saveStatus === 'saving' || imageUploads.size > 0">
              {{ store.saveStatus === 'saving' ? t('teacher.quizEditor.saving') : t('teacher.quizEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.quizEditor.leaveDialog.title')"
      :text="t('teacher.quizEditor.leaveDialog.text')"
      :confirm-label="t('teacher.quizEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.quizEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import { MAX_QUESTIONS, MAX_QUIZZES_PER_TEACHER, QUIZ_TITLE_MAX_LENGTH, QUIZ_ACTIVITY, type AiGenerateResponse } from '@nataskium/shared/schemas'
import { computed, nextTick, toRaw, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, onBeforeRouteLeave, useI18n, useLocalePath } from '#imports'
import { playUrl } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { AiInlineGenerator } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace } from '@/shared/editor'
import QuestionCard from './components/QuestionCard.vue'
import { issueText } from './quizErrors'
import { useQuizEditorStore } from './store'

const props = defineProps<{
  // Нет id — новая викторина
  quizId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useQuizEditorStore()

const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const questionsError = computed(() => fieldError('questions'))
// После правки задание снова «не сохранено»: плашка пропадает, пока учитель не нажмёт «Сохранить»
const imageUploads = ref(new Set<symbol>())
const hasPendingChanges = computed(() => store.isDirty || imageUploads.value.size > 0)
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !hasPendingChanges.value)
const savedNotice = ref<HTMLElement | null>(null)
const form = useTemplateRef<HTMLFormElement>('form')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')
const copyMessage = ref('')
const isLeaveOpen = ref(false)
const questionKeys = new WeakMap<object, number>()
let nextQuestionKey = 0

function questionKey(question: object): number {
  const raw = toRaw(question)
  const key = questionKeys.get(raw) ?? nextQuestionKey++
  questionKeys.set(raw, key)
  return key
}

function setImageUploading(key: symbol, active: boolean): void {
  if (active) imageUploads.value.add(key)
  else imageUploads.value.delete(key)
}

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
const errorMessage = computed(() => {
  if (store.saveStatus === 'tooLarge') return t('teacher.quizEditor.tooLarge')
  if (store.saveStatus === 'limitReached') return t('teacher.quizEditor.limitReached', { max: MAX_QUIZZES_PER_TEACHER })
  if (store.saveStatus === 'imageUnavailable') return t('teacher.quizEditor.imageUnavailable')
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.quizEditor.saveFailed')
  if (store.saveStatus === 'invalid') return t('teacher.quizEditor.invalid')
  return ''
})

function fieldError(key: string): string | undefined {
  const message = store.fieldErrors[key]
  return message === undefined ? undefined : issueText(key, message, t)
}

// После создания страница меняется на /teacher/quiz/<id>, и store уже хранит эту викторину: заново её не грузим
// Старая страница размонтируется, когда новая уже могла стартовать: решение о сбросе держим здесь
let isHandingOver = false

async function start(): Promise<void> {
  if (props.quizId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.quizId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.quizId)
}

const remainingQuestionsForAi = computed(() => {
  const questions = store.quiz.questions
  if (
    questions.length === 1 &&
    questions[0]!.text.trim() === '' &&
    questions[0]!.imageId === null &&
    questions[0]!.options.every((option) => option.text.trim() === '' && option.imageId === null)
  ) {
    return MAX_QUESTIONS
  }
  return Math.max(0, MAX_QUESTIONS - questions.length)
})

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== QUIZ_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, questions: result.questions })
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  Object.assign(store.quiz, patch)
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

async function save(): Promise<boolean> {
  if (imageUploads.value.size > 0) return false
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
      await navigateTo(localePath(`${TEACHER_PATHS.quizEdit}/${store.id}`), { replace: true })
    } finally {
      // Новая страница к этому времени уже забрала передачу; не удалась навигация — передачи не было
      store.handoverId = null
      isHandingOver = false
    }
  }
  return isSaved
}

// «Пройти задание»: учитель проходит своё задание так, как его увидят ученики (результаты не сохраняются)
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
  if (hasPendingChanges.value) event.preventDefault()
}

// Переход ждёт выбора в диалоге: «Уйти» разрешает его, любое закрытие диалога — отменяет
let resolveLeave: ((canLeave: boolean) => void) | null = null

function answerLeave(canLeave: boolean): void {
  resolveLeave?.(canLeave)
  resolveLeave = null
}

watch(isLeaveOpen, (isOpen) => {
  if (!isOpen) answerLeave(false)
})

onBeforeRouteLeave(() => {
  if (!hasPendingChanges.value) return true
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
  // Состояние не переносится между заходами; исключение — переход после создания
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
  font-size: 15px;
  font-weight: 500;
  line-height: 1.4;

  &::before {
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    margin-top: 1px;
    border-radius: 50%;
    color: var(--color-white);
    font-size: 13px;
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
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 14px;
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  line-height: 1.2;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.24);
  }
}

%pill-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 52px;
  padding: 8px 16px;
  border: 0;
  border-radius: 999px;
  font: inherit;
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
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

.quiz-editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.quiz-editor__loading {
  margin: 0;
  color: var(--color-text-muted);
}

.quiz-editor__not-found,
.quiz-editor__error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 20px;
  border-radius: 22px;
  @include card-surface;

  p {
    margin: 0;
    font-weight: 500;
  }
}

.quiz-editor__back-link,
.quiz-editor__retry {
  @extend %soft-button;
}

.quiz-editor__form {
  display: flex;
  flex-direction: column;
}

.quiz-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.quiz-editor__label {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.3;
}

.quiz-editor__title-input {
  width: 100%;
  min-height: 52px;
  margin-top: 8px;
  padding: 10px 16px;
  border: 2px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: 14px;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: 17px;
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

.quiz-editor__group {
  margin-top: 0;
}

.quiz-editor__field-error {
  @extend %error;

  margin-top: 8px;
}

.quiz-editor__questions-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding-top: 16px;
  border-top: 2px solid rgb(var(--rgb-blue) / 0.13);

  @include tablet {
    margin-top: 4px;
    padding-top: 0;
    border-top: 0;
  }
}

.quiz-editor__questions-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.3;
}

.quiz-editor__questions-count {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 15px;
  font-weight: 500;
}

.quiz-editor__questions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 12px 0 0;
  padding: 0;
}

.quiz-editor__add {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 56px;
  margin-top: 12px;
  padding: 8px 16px;
  border: 2px dashed rgb(var(--rgb-blue) / 0.6);
  border-radius: 22px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-blue) / 0.06);
    }
  }

  &:active:not(:disabled) {
    background: rgb(var(--rgb-blue) / 0.14);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
}

.quiz-editor__saved {
  margin-bottom: 20px;
  padding: 16px;
  border-radius: 22px;
  background: rgb(var(--rgb-green) / 0.14);
}

.quiz-editor__saved-title {
  @extend %message;

  margin: 0;
  font-size: 18px;
  font-weight: 700;

  &::before {
    content: '✓';
    content: '✓' / '';
    background: var(--color-green-dark);
  }
}

.quiz-editor__saved-hint {
  margin: 6px 0 0;
  font-size: 15px;
  line-height: 1.4;
}

.quiz-editor__saved-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;

  @include tablet {
    flex-direction: row;
    flex-wrap: wrap;
  }
}

.quiz-editor__saved-copy {
  @extend %pill-button;

  background: var(--color-white);
  color: var(--color-blue-dark);

  @include tablet {
    width: auto;
    padding-inline: 22px;
  }
}

.quiz-editor__saved-link {
  @extend %pill-button;

  background: var(--color-blue);
  color: var(--color-white);
  text-decoration: none;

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

// Пройти своё задание — зелёная, как «Начать» у ученика
.quiz-editor__saved-try {
  @extend %pill-button;

  background: var(--color-green);
  color: var(--color-text);
  text-decoration: none;

  @include tablet {
    width: auto;
    padding-inline: 22px;
  }
}

.quiz-editor__saved-copy-status {
  margin: 8px 0 0;
  font-size: 14px;
  font-weight: 500;

  &:empty {
    display: none;
  }
}

.quiz-editor__settings-section {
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

.quiz-editor__settings-title {
  @include editor-settings-title;
}

.quiz-editor__error-text {
  @extend %error;

  margin: 0;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgb(var(--rgb-orange) / 0.14);
}

.quiz-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.quiz-editor__actions {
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

.quiz-editor__save {
  @include editor-save-button;
}

@media (prefers-reduced-motion: reduce) {
  .quiz-editor__back-link,
  .quiz-editor__retry,
  .quiz-editor__title-input,
  .quiz-editor__add,
  .quiz-editor__saved-copy,
  .quiz-editor__saved-link,
  .quiz-editor__save {
    transition: none;
  }

  .quiz-editor__save:active {
    transform: none;
  }
}
</style>
