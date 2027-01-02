<template>
  <div class="combo-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.comboEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="combo-editor__problem">
      <p role="alert">{{ t('teacher.comboEditor.notFound') }}</p>
      <NuxtLink class="combo-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.comboEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="combo-editor__problem">
      <p role="alert">{{ t('teacher.comboEditor.loadError') }}</p>
      <button class="combo-editor__soft-button" type="button" @click="start">
        {{ t('teacher.comboEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="combo-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="combo" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="combo-editor__saved">
              <p class="combo-editor__saved-title">{{ t('teacher.comboEditor.saved') }}</p>
              <p class="combo-editor__saved-hint">{{ t('teacher.comboEditor.savedHint') }}</p>
              <div class="combo-editor__saved-actions">
                <button class="combo-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="combo-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="combo-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.comboEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="combo-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="combo-editor__meta-field">
            <label class="combo-editor__label" for="combo-title">{{ t('teacher.comboEditor.titleLabel') }}</label>
            <input
              id="combo-title"
              v-model="store.activity.title"
              class="combo-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.comboEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'combo-title-error' : undefined"
            >
            <p v-if="titleError" id="combo-title-error" class="combo-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="combo-editor__meta-field">
            <GroupSelect
              class="combo-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="combo-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <div class="combo-editor__section-head">
            <h2 id="combo-blocks-heading" class="combo-editor__section-title">
              {{ t('teacher.comboEditor.blocksHeading') }}
            </h2>
            <p class="combo-editor__counter">
              {{ t('teacher.comboEditor.blocksCount', { count: store.activity.blocks.length, max: MAX_COMBO_BLOCKS }) }}
            </p>
          </div>
          <p class="combo-editor__hint">{{ t('teacher.comboEditor.blocksHint') }}</p>

          <ol class="combo-editor__blocks" aria-labelledby="combo-blocks-heading">
            <ComboBlockCard
              v-for="(_, index) in store.activity.blocks"
              :key="blockKey(index)"
              :index="index"
              :is-last="index === store.activity.blocks.length - 1"
              :can-remove="store.canRemoveBlock"
              :disabled="isSaving"
              :field-error="fieldError"
              :upload-image="uploadImage"
            />
          </ol>

          <p v-if="blocksError" class="combo-editor__field-error" role="alert">{{ blocksError }}</p>

          <div class="combo-editor__add-bar">
            <p class="combo-editor__add-title">{{ t('teacher.comboEditor.addBlockHeading') }}</p>
            <div class="combo-editor__add-buttons">
              <button
                v-for="kind in COMBO_BLOCK_KINDS"
                :key="kind"
                class="combo-editor__add"
                type="button"
                :disabled="!store.canAddBlock || isSaving"
                @click="store.addBlock(kind)"
              >
                + {{ t(`gameTypes.${kind}.name`) }}
              </button>
            </div>
          </div>
          <p v-if="!store.canAddBlock" class="combo-editor__limit">
            {{ t('teacher.comboEditor.maxReached', { max: MAX_COMBO_BLOCKS }) }}
          </p>

          <p v-if="store.canAddBlock && store.remainingBlocksForAi < MIN_COMBO_BLOCKS" class="combo-editor__hint">
            {{ t('aiForm.comboInlineMinHint') }}
          </p>
          <AiInlineGenerator
            kind="combo"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            :max-count="Math.min(AI_COMBO_MAX_BLOCKS, store.remainingBlocksForAi)"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="combo-editor__settings-section" aria-labelledby="combo-settings-heading">
            <h2 id="combo-settings-heading" class="combo-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="combo"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="combo-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="combo-editor__unsaved">{{ t('teacher.comboEditor.unsaved') }}</p>
          <div class="combo-editor__actions">
            <span v-if="isUploading" role="status">{{ t('teacher.quizEditor.image.uploading') }}</span>
            <button class="combo-editor__save" type="submit" :disabled="isSaving || isUploading">
              {{ isSaving ? t('teacher.comboEditor.saving') : t('teacher.comboEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.comboEditor.leaveDialog.title')"
      :text="t('teacher.comboEditor.leaveDialog.text')"
      :confirm-label="t('teacher.comboEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.comboEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  AI_COMBO_MAX_BLOCKS,
  COMBO_ACTIVITY,
  COMBO_BLOCK_KINDS,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_COMBO_BLOCKS,
  MIN_COMBO_BLOCKS,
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
import ComboBlockCard from './components/ComboBlockCard.vue'
import { issueText } from './comboErrors'
import { useComboEditorStore } from './store'

const props = defineProps<{
  comboId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useComboEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const isUploading = provideImageUploads()
const hasPendingChanges = computed(() => store.isDirty || isUploading.value)
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const blocksError = computed(() => fieldError('blocks'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !hasPendingChanges.value)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.comboEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'imageUnavailable') return t('teacher.quizEditor.imageUnavailable')
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.comboEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidBlocks.length === 0) return t('teacher.comboEditor.invalid')
  return t('teacher.comboEditor.invalidBlocks', { blocks: store.invalidBlocks.join(', ') })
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

function uploadImage(file: File, signal?: AbortSignal): Promise<UploadedImage> {
  return authorizedRequest((accessToken) => imageApi.upload(file, accessToken, signal))
}

function fieldError(key: string): string | undefined {
  const error = store.errorOf(key)
  return error === undefined ? undefined : issueText(key, error, t)
}

const blockKeys = new WeakMap<object, number>()
let nextBlockKey = 0

function blockKey(index: number): number {
  const block = store.activity.blocks[index]
  if (block === undefined) return -1
  const raw = toRaw(block)
  const known = blockKeys.get(raw)
  if (known !== undefined) return known
  blockKeys.set(raw, nextBlockKey)
  return nextBlockKey++
}

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== COMBO_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, blocks: result.blocks })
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

let isHandingOver = false

async function start(): Promise<void> {
  if (props.comboId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.comboId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.comboId)
}

async function focusFirstError(): Promise<void> {
  await nextTick()
  const invalid = form.value?.querySelectorAll<HTMLElement>('[aria-invalid="true"]') ?? []
  for (const element of invalid) {
    if (element.closest('[data-ai-inline]') !== null) continue
    element.focus()
    return
  }
}

async function save(): Promise<boolean> {
  if (isUploading.value) return false
  const isSettingsValid = settings.value?.validate() ?? true
  const isContentValid = store.validate()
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
      await navigateTo(localePath(TEACHER_PATHS.combo.edit(store.id)), { replace: true })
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

onBeforeEditorLeave(() => {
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
  if (!isHandingOver) store.reset()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.combo-editor__loading {
  margin: 24px 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
}

.combo-editor__problem {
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

.combo-editor__soft-button {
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

.combo-editor__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.combo-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 8px;
  padding: 18px;
  border: 1px solid rgb(var(--rgb-green) / 0.35);
  border-radius: var(--radius-l);
  background: rgb(var(--rgb-green) / 0.1);
}

.combo-editor__saved-title {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 700;
}

.combo-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.combo-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.combo-editor__saved-copy,
.combo-editor__saved-try,
.combo-editor__saved-link {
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

.combo-editor__saved-copy {
  background: var(--color-blue-action);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.combo-editor__saved-try,
.combo-editor__saved-link {
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
  background: var(--color-white);
  color: var(--color-blue-dark);
}

.combo-editor__saved-copy-status {
  min-height: 1.3em;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.combo-editor__label {
  font-size: var(--text-m);
  font-weight: 700;
}

.combo-editor__title-input {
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

.combo-editor__group-select {
  margin-top: 0;
}

.combo-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.combo-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.combo-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.combo-editor__hint {
  margin: -4px 0 4px;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.combo-editor__blocks {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.combo-editor__add-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.05);
  border: 1px dashed rgb(var(--rgb-blue) / 0.35);
}

.combo-editor__add-title {
  margin: 0;
  font-size: var(--text-s);
  font-weight: 700;
  color: var(--color-blue-dark);
}

.combo-editor__add-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.combo-editor__add {
  @include editor-add-button-small;
}

.combo-editor__limit {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.combo-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;

  @include desktop {
    gap: 0;
    margin-top: 0;
  }
}

.combo-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.combo-editor__settings-title {
  @include editor-settings-title;
}

.combo-editor__field-error,
.combo-editor__error-text {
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

.combo-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.combo-editor__actions {
  display: flex;
  justify-content: center;
}

.combo-editor__save {
  @include editor-save-button;
}
</style>
