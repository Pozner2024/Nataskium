<template>
  <div class="flip-pairs-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.flipPairsEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="flip-pairs-editor__problem">
      <p role="alert">{{ t('teacher.flipPairsEditor.notFound') }}</p>
      <NuxtLink class="flip-pairs-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.flipPairsEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="flip-pairs-editor__problem">
      <p role="alert">{{ t('teacher.flipPairsEditor.loadError') }}</p>
      <button class="flip-pairs-editor__soft-button" type="button" @click="start">
        {{ t('teacher.flipPairsEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="flip-pairs-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="flippairs" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="flip-pairs-editor__saved">
              <p class="flip-pairs-editor__saved-title">{{ t('teacher.flipPairsEditor.saved') }}</p>
              <p class="flip-pairs-editor__saved-hint">{{ t('teacher.flipPairsEditor.savedHint') }}</p>
              <div class="flip-pairs-editor__saved-actions">
                <button class="flip-pairs-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="flip-pairs-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="flip-pairs-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.flipPairsEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="flip-pairs-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="flip-pairs-editor__meta-field">
            <label class="flip-pairs-editor__label" for="flip-pairs-title">{{ t('teacher.flipPairsEditor.titleLabel') }}</label>
            <input
              id="flip-pairs-title"
              v-model="store.activity.title"
              class="flip-pairs-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.flipPairsEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'flip-pairs-title-error' : undefined"
            >
            <p v-if="titleError" id="flip-pairs-title-error" class="flip-pairs-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="flip-pairs-editor__meta-field">
            <GroupSelect
              class="flip-pairs-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="flip-pairs-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <div class="flip-pairs-editor__section-head">
            <h2 id="flip-pairs-cards-heading" class="flip-pairs-editor__section-title">
              {{ t('teacher.flipPairsEditor.cardsHeading') }}
            </h2>
            <p class="flip-pairs-editor__counter">
              {{ t('teacher.flipPairsEditor.cardsCount', { count: store.activity.cards.length, max: MAX_FLIP_PAIRS }) }}
            </p>
          </div>
          <p class="flip-pairs-editor__hint">{{ t('teacher.flipPairsEditor.cardsHint') }}</p>

          <ol class="flip-pairs-editor__cards" aria-labelledby="flip-pairs-cards-heading">
            <li v-for="(card, index) in store.activity.cards" :key="cardKey(index)" class="flip-pairs-editor__card">
              <div class="flip-pairs-editor__card-head">
                <span class="flip-pairs-editor__card-number">
                  {{ t('teacher.flipPairsEditor.cardLabel', { n: index + 1 }) }}
                </span>
                <button
                  class="flip-pairs-editor__remove"
                  type="button"
                  :disabled="!store.canRemoveCard || isSaving"
                  @click="store.removeCard(index)"
                >
                  {{ t('teacher.flipPairsEditor.removeCard') }}
                </button>
              </div>

              <label class="flip-pairs-editor__sub-label" :for="`flip-pairs-text-${index}`">
                {{ t('teacher.flipPairsEditor.cardTextLabel') }}
              </label>
              <input
                :id="`flip-pairs-text-${index}`"
                v-model="card.text"
                class="flip-pairs-editor__input"
                type="text"
                :maxlength="FLIP_PAIRS_CARD_TEXT_MAX_LENGTH"
                :placeholder="card.imageId === null ? t('teacher.flipPairsEditor.cardTextPlaceholder') : t('teacher.flipPairsEditor.cardTextOptional')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`cards.${index}.text`) !== undefined"
                :aria-describedby="fieldError(`cards.${index}.text`) ? `flip-pairs-text-${index}-error` : undefined"
              >
              <p
                v-if="fieldError(`cards.${index}.text`)"
                :id="`flip-pairs-text-${index}-error`"
                class="flip-pairs-editor__field-error"
                role="alert"
              >
                {{ fieldError(`cards.${index}.text`) }}
              </p>

              <ImageField
                class="flip-pairs-editor__image-field"
                variant="card"
                :image-url="store.cardImageUrl(index)"
                :source-file="store.cardImageSource(index)"
                :label="t('teacher.flipPairsEditor.cardImageLabel', { n: index + 1 })"
                :disabled="isSaving"
                :upload="uploadCardImage"
                @change="(image, source) => store.setCardImage(index, image, source)"
              />
              <p
                v-if="fieldError(`cards.${index}.imageId`)"
                class="flip-pairs-editor__field-error"
                role="alert"
              >
                {{ fieldError(`cards.${index}.imageId`) }}
              </p>
            </li>
          </ol>

          <p v-if="cardsError" class="flip-pairs-editor__field-error" role="alert">{{ cardsError }}</p>

          <button
            class="flip-pairs-editor__add"
            type="button"
            :disabled="!store.canAddCard || isSaving"
            @click="addCard"
          >
            {{ t('teacher.flipPairsEditor.addCard') }}
          </button>
          <p v-if="!store.canAddCard" class="flip-pairs-editor__limit">
            {{ t('teacher.flipPairsEditor.maxReached', { max: MAX_FLIP_PAIRS }) }}
          </p>

          <AiInlineGenerator
            kind="flippairs"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            :max-count="remainingCardsForAi"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="flip-pairs-editor__settings-section" aria-labelledby="flip-pairs-settings-heading">
            <h2 id="flip-pairs-settings-heading" class="flip-pairs-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="flippairs"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="flip-pairs-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="flip-pairs-editor__unsaved">{{ t('teacher.flipPairsEditor.unsaved') }}</p>
          <div class="flip-pairs-editor__actions">
            <span v-if="isUploading" role="status">{{ t('teacher.quizEditor.image.uploading') }}</span>
            <button class="flip-pairs-editor__save" type="submit" :disabled="isSaving || isUploading">
              {{ isSaving ? t('teacher.flipPairsEditor.saving') : t('teacher.flipPairsEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.flipPairsEditor.leaveDialog.title')"
      :text="t('teacher.flipPairsEditor.leaveDialog.text')"
      :confirm-label="t('teacher.flipPairsEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.flipPairsEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  FLIP_PAIRS_ACTIVITY,
  FLIP_PAIRS_CARD_TEXT_MAX_LENGTH,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_FLIP_PAIRS,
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
import { ImageField, provideImageUploads } from '@/features/image-field'
import { AppConfirmDialog, TEACHER_PATHS } from '@/shared'
import { EditorCheatSheet, EditorSkeleton, EditorWorkspace, onBeforeEditorLeave } from '@/shared/editor'
import { issueText } from './flipPairsErrors'
import { useFlipPairsEditorStore } from './store'

const props = defineProps<{
  flipPairsId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useFlipPairsEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const isUploading = provideImageUploads()
const hasPendingChanges = computed(() => store.isDirty || isUploading.value)
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const cardsError = computed(() => fieldError('cards'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !hasPendingChanges.value)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.flipPairsEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'imageUnavailable') return t('teacher.quizEditor.imageUnavailable')
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.flipPairsEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidCards.length === 0) return t('teacher.flipPairsEditor.invalid')
  return t('teacher.flipPairsEditor.invalidCards', { cards: store.invalidCards.join(', ') })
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

function uploadCardImage(file: File, signal?: AbortSignal): Promise<UploadedImage> {
  return authorizedRequest((accessToken) => imageApi.upload(file, accessToken, signal))
}

function fieldError(key: string): string | undefined {
  const error = store.errorOf(key)
  return error === undefined ? undefined : issueText(key, error, t)
}

const cardKeys = new WeakMap<object, number>()
let nextCardKey = 0

function cardKey(index: number): number {
  const card = store.activity.cards[index]
  if (card === undefined) return -1
  const raw = toRaw(card)
  const known = cardKeys.get(raw)
  if (known !== undefined) return known
  cardKeys.set(raw, nextCardKey)
  return nextCardKey++
}

async function addCard(): Promise<void> {
  store.addCard()
  await nextTick()
  form.value?.querySelector<HTMLInputElement>(`#flip-pairs-text-${store.activity.cards.length - 1}`)?.focus()
}

const remainingCardsForAi = computed(() => {
  const isAllBlank = store.activity.cards.every((card) => card.text.trim() === '' && card.imageId === null)
  return isAllBlank ? MAX_FLIP_PAIRS : Math.max(0, MAX_FLIP_PAIRS - store.activity.cards.length)
})

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== FLIP_PAIRS_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, cards: result.cards })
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
  if (props.flipPairsId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.flipPairsId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.flipPairsId)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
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
      await navigateTo(localePath(TEACHER_PATHS.flippairs.edit(store.id)), { replace: true })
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

.flip-pairs-editor__loading {
  margin: 24px 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
}

.flip-pairs-editor__problem {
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

.flip-pairs-editor__soft-button {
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

.flip-pairs-editor__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.flip-pairs-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 8px;
  padding: 18px;
  border: 1px solid rgb(var(--rgb-green) / 0.35);
  border-radius: var(--radius-l);
  background: rgb(var(--rgb-green) / 0.1);
}

.flip-pairs-editor__saved-title {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 700;
}

.flip-pairs-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.flip-pairs-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.flip-pairs-editor__saved-copy,
.flip-pairs-editor__saved-try,
.flip-pairs-editor__saved-link {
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

.flip-pairs-editor__saved-copy {
  background: var(--color-blue-action);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.flip-pairs-editor__saved-try,
.flip-pairs-editor__saved-link {
  background: var(--color-white);
  color: var(--color-blue-dark);
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
}

.flip-pairs-editor__saved-copy-status {
  min-height: 1.3em;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.flip-pairs-editor__label {
  font-size: var(--text-m);
  font-weight: 700;
}

.flip-pairs-editor__title-input,
.flip-pairs-editor__input {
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

.flip-pairs-editor__group-select {
  margin-top: 0;
}

.flip-pairs-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.flip-pairs-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.flip-pairs-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.flip-pairs-editor__hint {
  margin: -4px 0 4px;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.flip-pairs-editor__cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.flip-pairs-editor__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.flip-pairs-editor__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.flip-pairs-editor__card-number {
  font-size: var(--text-m);
  font-weight: 700;
  color: var(--color-blue-dark);
}

.flip-pairs-editor__remove {
  @include editor-remove-button;
}

.flip-pairs-editor__sub-label {
  font-size: var(--text-s);
  font-weight: 600;
  color: var(--color-text-muted);
}

.flip-pairs-editor__image-field {
  margin-top: 2px;
}

.flip-pairs-editor__add {
  @include editor-add-button;
}

.flip-pairs-editor__limit {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.flip-pairs-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.flip-pairs-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;

  @include desktop {
    gap: 0;
    margin-top: 0;
  }
}

.flip-pairs-editor__settings-title {
  @include editor-settings-title;
}

.flip-pairs-editor__field-error,
.flip-pairs-editor__error-text {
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

.flip-pairs-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.flip-pairs-editor__actions {
  display: flex;
  justify-content: center;
}

.flip-pairs-editor__save {
  @include editor-save-button;
}
</style>
