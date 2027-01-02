<template>
  <div class="puzzle-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.quizEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="puzzle-editor__notice">
      <p role="alert">{{ t('teacher.quizEditor.notFound') }}</p>
      <NuxtLink class="puzzle-editor__link" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.quizEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="puzzle-editor__notice">
      <p role="alert">{{ t('teacher.puzzleEditor.loadError') }}</p>
      <button class="puzzle-editor__link" type="button" @click="start">{{ t('teacher.activities.retry') }}</button>
    </div>

    <form v-else ref="form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="puzzle" />
        </template>

        <template v-if="showSaved" #notice>
          <div ref="savedNotice" class="puzzle-editor__notice puzzle-editor__notice--saved" role="status">
            <strong>{{ t('teacher.puzzleEditor.saved') }}</strong>
            <p class="puzzle-editor__hint">{{ t('teacher.puzzleEditor.savedHint') }}</p>
            <div class="puzzle-editor__links">
              <button class="puzzle-editor__link" type="button" @click="copyLink">
                {{ t('teacher.quizEditor.settings.copy') }}
              </button>
              <NuxtLink class="puzzle-editor__link" :to="previewPath">{{ t('teacher.quizEditor.tryActivity') }}</NuxtLink>
              <NuxtLink class="puzzle-editor__link" :to="localePath(TEACHER_PATHS.activities)">
                {{ t('teacher.quizEditor.toActivities') }}
              </NuxtLink>
            </div>
            <p v-if="copyMessage" class="puzzle-editor__hint">{{ copyMessage }}</p>
          </div>
        </template>

        <template #meta>
          <div class="puzzle-editor__field">
            <label class="puzzle-editor__label" for="puzzle-title">{{ t('teacher.puzzleEditor.titleLabel') }}</label>
            <input
              id="puzzle-title"
              v-model="store.activity.title"
              class="puzzle-editor__title"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.puzzleEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="Boolean(titleError)"
              :aria-describedby="titleError ? 'puzzle-title-error' : undefined"
              @input="delete store.fieldErrors.title"
            >
            <p v-if="titleError" id="puzzle-title-error" class="puzzle-editor__error" role="alert">{{ titleError }}</p>
          </div>
          <div class="puzzle-editor__field">
            <GroupSelect
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="Boolean(store.fieldErrors.group)"
              plain
              @change="changeGroup"
            />
            <p v-if="store.fieldErrors.group" id="quiz-group-error" class="puzzle-editor__error" role="alert">
              {{ t('teacher.quizEditor.errors.groupRequired') }}
            </p>
          </div>
        </template>

        <template #main>
          <section class="puzzle-editor__card" aria-labelledby="puzzle-image-heading">
            <h2 id="puzzle-image-heading" class="puzzle-editor__label">{{ t('teacher.puzzleEditor.image') }}</h2>
            <p v-if="!store.id" class="puzzle-editor__hint">{{ t('teacher.puzzleEditor.publishHint') }}</p>
            <ImageField
              class="puzzle-editor__image"
              variant="card"
              :image-url="store.imageUrl"
              :source-file="store.sourceFile"
              :label="t('teacher.puzzleEditor.image')"
              :add-label="t('teacher.puzzleEditor.addImage')"
              require-crop
              :disabled="isSaving"
              :upload="uploadImage"
              :invalid="Boolean(imageError)"
              :described-by="imageError ? 'puzzle-image-error' : undefined"
              @change="store.setImage"
            />
            <p v-if="imageError" id="puzzle-image-error" class="puzzle-editor__error" role="alert">{{ imageError }}</p>

            <fieldset class="puzzle-editor__sizes" :disabled="isSaving">
              <legend class="puzzle-editor__label">{{ t('teacher.puzzleEditor.size') }}</legend>
              <label v-for="size in PUZZLE_SIZES" :key="size" class="puzzle-editor__choice">
                <input v-model="store.activity.content.size" class="puzzle-editor__radio" type="radio" name="puzzle-size" :value="size">
                <span class="puzzle-editor__option">
                  <svg width="30" height="30" :viewBox="boardViewBox(size)" fill="none" stroke="currentColor" aria-hidden="true">
                    <path v-for="n in size * size" :key="n" :d="puzzlePiecePath(n - 1, size)" vector-effect="non-scaling-stroke" />
                  </svg>
                  {{ size }} × {{ size }}
                </span>
              </label>
            </fieldset>

            <svg
              v-if="store.imageUrl && !previewFailed"
              class="puzzle-editor__preview"
              :viewBox="boardViewBox(gridSize)"
              role="img"
              :aria-label="t('teacher.puzzleEditor.preview', { count: gridSize * gridSize })"
            >
              <image :href="store.imageUrl" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" @error="previewFailed = true" />
              <path
                v-for="n in gridSize * gridSize"
                :key="n"
                :d="puzzlePiecePath(n - 1, gridSize)"
                vector-effect="non-scaling-stroke"
              />
            </svg>
          </section>
        </template>

        <template #settings>
          <h2 class="puzzle-editor__settings-title">{{ t('teacher.quizEditor.settings.title') }}</h2>
          <ActivitySettings
            ref="settings"
            :settings="store.activity"
            :disabled="isSaving"
            kind="puzzle"
            compact
            @update="updateSettings"
          />
        </template>

        <template #actions>
          <p v-if="saveError" class="puzzle-editor__error" role="alert">{{ saveError }}</p>
          <p v-if="store.isDirty && !isSaving" class="puzzle-editor__hint">{{ t('teacher.quizEditor.unsaved') }}</p>
          <button class="puzzle-editor__save" type="submit" :disabled="isSaving || isUploading">
            {{ isSaving ? t('teacher.quizEditor.saving') : t('teacher.quizEditor.save') }}
          </button>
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
import { MAX_ACTIVITIES_PER_TEACHER, PUZZLE_SIZES, QUIZ_TITLE_MAX_LENGTH } from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useI18n, useLocalePath } from '#imports'
import { imageApi, playUrl, type UploadedImage } from '@/entities/quiz'
import { ActivitySettings, GroupSelect, type ActivitySettingsValue } from '@/features/activity-settings'
import { authorizedRequest, useSessionDraft } from '@/features/auth'
import { ImageField } from '@/features/image-field'
import { AppConfirmDialog, PUZZLE_CELL, TEACHER_PATHS, puzzlePiecePath } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace, onBeforeEditorLeave } from '@/shared/editor'
import { usePuzzleEditorStore } from './store'

const props = defineProps<{ puzzleId?: string }>()
const { t } = useI18n()
const localePath = useLocalePath()
const store = usePuzzleEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')
const copyMessage = ref('')
const isLeaveOpen = ref(false)
const isUploading = ref(false)
const previewFailed = ref(false)
const gridSize = computed(() => store.activity.content.size)
const isSaving = computed(() => store.saveStatus === 'saving')
const showSaved = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const previewPath = computed(() => store.shareToken ? localePath(`/play/${encodeURIComponent(store.shareToken)}`) : '')

const titleError = computed(() => {
  const error = store.fieldErrors.title
  if (!error) return ''
  if (error === 'Text is required') return t('teacher.quizEditor.errors.required')
  if (error.startsWith('Text must be at most')) return t('teacher.quizEditor.errors.tooLong', { max: QUIZ_TITLE_MAX_LENGTH })
  return t('teacher.quizEditor.errors.invalidChars')
})

const imageError = computed(() => {
  if (store.saveStatus === 'imageUnavailable' || previewFailed.value) return t('teacher.puzzleEditor.imageUnavailable')
  return store.fieldErrors['content.imageId'] ? t('teacher.puzzleEditor.imageRequired') : ''
})

const saveError = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.quizEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.quizEditor.saveFailed')
  if (store.saveStatus === 'invalid' || imageError.value) return t('teacher.quizEditor.invalid')
  return ''
})

watch(() => store.imageUrl, () => { previewFailed.value = false })
watch(showSaved, async (shown) => {
  copyMessage.value = ''
  if (!shown) return
  await nextTick()
  savedNotice.value?.scrollIntoView({ block: 'center' })
}, { immediate: true })

function boardViewBox(size: number): string {
  const side = size * PUZZLE_CELL
  return `0 0 ${side} ${side}`
}

async function uploadImage(file: File): Promise<UploadedImage> {
  isUploading.value = true
  try {
    return await authorizedRequest((token) => imageApi.upload(file, token))
  } finally {
    isUploading.value = false
  }
}

function changeGroup(group: string): void {
  store.activity.group = group
  delete store.fieldErrors.group
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  if (patch.timer !== undefined) store.activity.timer = patch.timer
  if (patch.hiddenFromLibrary !== undefined) store.activity.hiddenFromLibrary = patch.hiddenFromLibrary
  if (patch.introTheme !== undefined) store.activity.introTheme = patch.introTheme
}

let isHandingOver = false

function start(): void {
  if (props.puzzleId === undefined) {
    store.reset()
    return
  }
  if (store.handoverId === props.puzzleId) {
    store.handoverId = null
    return
  }
  void store.load(props.puzzleId)
}

async function save(): Promise<void> {
  if (isUploading.value || isSaving.value) return
  const isNew = store.id === null
  const valid = settings.value?.validate() ?? true
  if (previewFailed.value || !await store.save(valid)) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus()
    return
  }
  if (!isNew || !store.id) return
  isHandingOver = true
  store.handoverId = store.id
  try {
    await navigateTo(localePath(TEACHER_PATHS.puzzle.edit(store.id)), { replace: true })
  } finally {
    store.handoverId = null
    isHandingOver = false
  }
}

async function copyLink(): Promise<void> {
  if (!store.shareToken) return
  try {
    await navigator.clipboard.writeText(playUrl(store.shareToken))
    copyMessage.value = t('teacher.activities.linkCopied')
  } catch {
    copyMessage.value = t('teacher.activities.copyFailed')
  }
}

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (store.isDirty || isUploading.value) event.preventDefault()
}

let resolveLeave: ((canLeave: boolean) => void) | null = null

function answerLeave(canLeave: boolean): void {
  resolveLeave?.(canLeave)
  resolveLeave = null
}

watch(isLeaveOpen, (isOpen) => {
  if (!isOpen) answerLeave(false)
})

useSessionDraft(() => store.isDirty || isUploading.value)

onBeforeEditorLeave(() => {
  if (!store.isDirty && !isUploading.value) return true
  isLeaveOpen.value = true
  return new Promise<boolean>((resolve) => {
    resolveLeave = resolve
  })
})

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  start()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeUnload)
  if (!isHandingOver) store.reset()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.puzzle-editor__notice,
.puzzle-editor__card {
  @include card-surface;

  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-l);
}

.puzzle-editor__notice--saved {
  border-color: rgb(var(--rgb-green) / 0.35);
  background: rgb(var(--rgb-green) / 0.1);
}

.puzzle-editor__links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.puzzle-editor__link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 16px;
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: var(--radius-pill);
  color: var(--color-blue-dark);
  background: var(--color-white);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.puzzle-editor__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.puzzle-editor__label {
  margin: 0;
  padding: 0;
  font-size: var(--text-m);
  font-weight: 700;
}

.puzzle-editor__title {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.26);
  border-radius: var(--radius-m);
  color: var(--color-text);
  background: var(--color-white);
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

.puzzle-editor__image {
  &:not(.image-field--filled) {
    border-color: rgb(var(--rgb-blue) / 0.45);
    background-color: rgb(var(--rgb-blue) / 0.06);
  }

  &:not(.image-field--filled) :deep(.image-field__pick) {
    width: 100%;
    min-height: 68px;
    font-size: var(--text-m);
  }

  :deep(.image-field__preview) {
    display: none;
  }
}

.puzzle-editor__sizes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 10px 0 0;
  border: 0;
}

.puzzle-editor__choice {
  position: relative;
}

.puzzle-editor__radio {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);

  &:checked + .puzzle-editor__option {
    border-color: var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.1);
    color: var(--color-blue-dark);
  }

  &:focus-visible + .puzzle-editor__option {
    outline: 2px solid var(--focus-color);
    outline-offset: 2px;
  }

  &:disabled + .puzzle-editor__option {
    opacity: 0.6;
    cursor: progress;
  }
}

.puzzle-editor__option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 0 8px;
  border: 2px solid rgb(var(--rgb-blue) / 0.15);
  border-radius: var(--radius-m);
  color: var(--color-text-muted);
  font-size: var(--text-m);
  font-weight: 700;
  cursor: pointer;
}

.puzzle-editor__preview {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.08);
  fill: none;
  stroke: var(--color-white);
  stroke-width: 1.5;

  path {
    filter: drop-shadow(0 1px 1px rgb(var(--rgb-text) / 0.65));
  }
}

.puzzle-editor__hint,
.puzzle-editor__error {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.puzzle-editor__error {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: var(--color-text);
  font-weight: 600;

  &::before {
    content: '!' / '';
    flex: none;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    color: var(--color-white);
    background: var(--color-orange-dark);
    font-size: var(--text-xs);
    font-weight: 700;
  }
}

.puzzle-editor__settings-title {
  @include editor-settings-title;
}

.puzzle-editor__save {
  @include editor-save-button;
}
</style>
