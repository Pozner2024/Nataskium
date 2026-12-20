<template>
  <div class="rank-order-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.rankOrderEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="rank-order-editor__problem">
      <p role="alert">{{ t('teacher.rankOrderEditor.notFound') }}</p>
      <NuxtLink class="rank-order-editor__soft-button" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.rankOrderEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="rank-order-editor__problem">
      <p role="alert">{{ t('teacher.rankOrderEditor.loadError') }}</p>
      <button class="rank-order-editor__soft-button" type="button" @click="start">
        {{ t('teacher.rankOrderEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="rank-order-editor__form" novalidate @submit.prevent="save">
      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="rankorder" />
        </template>

        <template #notice>
          <div role="status">
            <div v-if="isSavedNoticeShown" ref="savedNotice" class="rank-order-editor__saved">
              <p class="rank-order-editor__saved-title">{{ t('teacher.rankOrderEditor.saved') }}</p>
              <p class="rank-order-editor__saved-hint">{{ t('teacher.rankOrderEditor.savedHint') }}</p>
              <div class="rank-order-editor__saved-actions">
                <button class="rank-order-editor__saved-copy" type="button" @click="copyLink">
                  {{ t('teacher.quizEditor.settings.copy') }}
                </button>
                <NuxtLink class="rank-order-editor__saved-try" :to="previewPath">
                  {{ t('teacher.quizEditor.tryActivity') }}
                </NuxtLink>
                <NuxtLink class="rank-order-editor__saved-link" :to="localePath(TEACHER_PATHS.activities)">
                  {{ t('teacher.rankOrderEditor.toActivities') }}
                </NuxtLink>
              </div>
              <p class="rank-order-editor__saved-copy-status">{{ copyMessage }}</p>
            </div>
          </div>
        </template>

        <template #meta>
          <div class="rank-order-editor__meta-field">
            <label class="rank-order-editor__label" for="rank-order-title">{{ t('teacher.rankOrderEditor.titleLabel') }}</label>
            <input
              id="rank-order-title"
              v-model="store.activity.title"
              class="rank-order-editor__title-input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.rankOrderEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'rank-order-title-error' : undefined"
            >
            <p v-if="titleError" id="rank-order-title-error" class="rank-order-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="rank-order-editor__meta-field">
            <GroupSelect
              class="rank-order-editor__group-select"
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="rank-order-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <label class="rank-order-editor__label" for="rank-order-prompt">{{ t('teacher.rankOrderEditor.promptLabel') }}</label>
          <textarea
            id="rank-order-prompt"
            v-model="store.activity.prompt"
            class="rank-order-editor__textarea"
            rows="2"
            :maxlength="RANK_ORDER_PROMPT_MAX_LENGTH"
            :placeholder="t('teacher.rankOrderEditor.promptPlaceholder')"
            :disabled="isSaving"
            :aria-invalid="promptError !== undefined"
            :aria-describedby="promptError ? 'rank-order-prompt-error' : undefined"
          />
          <p v-if="promptError" id="rank-order-prompt-error" class="rank-order-editor__field-error" role="alert">{{ promptError }}</p>

          <div class="rank-order-editor__labels-grid">
            <div class="rank-order-editor__label-field">
              <label class="rank-order-editor__sub-label" for="rank-order-start-label">
                {{ t('teacher.rankOrderEditor.startLabel') }}
              </label>
              <input
                id="rank-order-start-label"
                v-model="store.activity.startLabel"
                class="rank-order-editor__input"
                type="text"
                :maxlength="RANK_ORDER_LABEL_MAX_LENGTH"
                :placeholder="t('teacher.rankOrderEditor.startPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="startLabelError !== undefined"
                :aria-describedby="startLabelError ? 'rank-order-start-label-error' : undefined"
              >
              <p v-if="startLabelError" id="rank-order-start-label-error" class="rank-order-editor__field-error" role="alert">
                {{ startLabelError }}
              </p>
            </div>

            <div class="rank-order-editor__label-field">
              <label class="rank-order-editor__sub-label" for="rank-order-end-label">
                {{ t('teacher.rankOrderEditor.endLabel') }}
              </label>
              <input
                id="rank-order-end-label"
                v-model="store.activity.endLabel"
                class="rank-order-editor__input"
                type="text"
                :maxlength="RANK_ORDER_LABEL_MAX_LENGTH"
                :placeholder="t('teacher.rankOrderEditor.endPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="endLabelError !== undefined"
                :aria-describedby="endLabelError ? 'rank-order-end-label-error' : undefined"
              >
              <p v-if="endLabelError" id="rank-order-end-label-error" class="rank-order-editor__field-error" role="alert">
                {{ endLabelError }}
              </p>
            </div>
          </div>

          <div class="rank-order-editor__section-head">
            <h2 id="rank-order-items-heading" class="rank-order-editor__section-title">
              {{ t('teacher.rankOrderEditor.itemsHeading') }}
            </h2>
            <p class="rank-order-editor__counter">
              {{ t('teacher.rankOrderEditor.itemsCount', { count: store.activity.items.length, max: MAX_RANK_ORDER_ITEMS }) }}
            </p>
          </div>
          <p class="rank-order-editor__hint">{{ t('teacher.rankOrderEditor.itemsHint') }}</p>

          <ol class="rank-order-editor__items" aria-labelledby="rank-order-items-heading">
            <li v-for="(item, index) in store.activity.items" :key="itemKey(index)" class="rank-order-editor__item">
              <div class="rank-order-editor__item-head">
                <span class="rank-order-editor__item-number">
                  {{ t('teacher.rankOrderEditor.itemLabel', { n: index + 1 }) }}
                </span>
                <div class="rank-order-editor__item-controls">
                  <button
                    class="rank-order-editor__move"
                    type="button"
                    :disabled="index === 0 || isSaving"
                    :aria-label="t('teacher.rankOrderEditor.moveUp')"
                    @click="store.moveItem(index, index - 1)"
                  >
                    ↑
                  </button>
                  <button
                    class="rank-order-editor__move"
                    type="button"
                    :disabled="index === store.activity.items.length - 1 || isSaving"
                    :aria-label="t('teacher.rankOrderEditor.moveDown')"
                    @click="store.moveItem(index, index + 1)"
                  >
                    ↓
                  </button>
                  <button
                    class="rank-order-editor__remove"
                    type="button"
                    :disabled="!store.canRemoveItem || isSaving"
                    @click="store.removeItem(index)"
                  >
                    {{ t('teacher.rankOrderEditor.removeItem') }}
                  </button>
                </div>
              </div>

              <label class="rank-order-editor__sub-label" :for="`rank-order-text-${index}`">
                {{ t('teacher.rankOrderEditor.itemTextLabel') }}
              </label>
              <input
                :id="`rank-order-text-${index}`"
                v-model="item.text"
                class="rank-order-editor__input"
                type="text"
                :maxlength="RANK_ORDER_ITEM_TEXT_MAX_LENGTH"
                :placeholder="t('teacher.rankOrderEditor.itemTextPlaceholder')"
                :disabled="isSaving"
                :aria-invalid="fieldError(`items.${index}.text`) !== undefined"
                :aria-describedby="fieldError(`items.${index}.text`) ? `rank-order-text-${index}-error` : undefined"
              >
              <p
                v-if="fieldError(`items.${index}.text`)"
                :id="`rank-order-text-${index}-error`"
                class="rank-order-editor__field-error"
                role="alert"
              >
                {{ fieldError(`items.${index}.text`) }}
              </p>

              <ImageField
                class="rank-order-editor__image-field"
                variant="card"
                :image-url="store.itemImageUrl(index)"
                :source-file="store.itemImageSource(index)"
                :label="t('teacher.rankOrderEditor.itemImageLabel', { n: index + 1 })"
                :disabled="isSaving"
                :upload="uploadItemImage"
                @change="(image, source) => store.setItemImage(index, image, source)"
              />
              <p
                v-if="fieldError(`items.${index}.imageId`)"
                class="rank-order-editor__field-error"
                role="alert"
              >
                {{ fieldError(`items.${index}.imageId`) }}
              </p>
            </li>
          </ol>

          <p v-if="itemsError" class="rank-order-editor__field-error" role="alert">{{ itemsError }}</p>

          <button
            class="rank-order-editor__add"
            type="button"
            :disabled="!store.canAddItem || isSaving"
            @click="addItem"
          >
            {{ t('teacher.rankOrderEditor.addItem') }}
          </button>
          <p v-if="!store.canAddItem" class="rank-order-editor__limit">
            {{ t('teacher.rankOrderEditor.maxReached', { max: MAX_RANK_ORDER_ITEMS }) }}
          </p>

          <AiInlineGenerator
            kind="rankorder"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            :max-count="MAX_RANK_ORDER_ITEMS"
            @generated="onAiGenerated"
          />
        </template>

        <template #settings>
          <section class="rank-order-editor__settings-section" aria-labelledby="rank-order-settings-heading">
            <h2 id="rank-order-settings-heading" class="rank-order-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="rankorder"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="rank-order-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="rank-order-editor__unsaved">{{ t('teacher.rankOrderEditor.unsaved') }}</p>
          <div class="rank-order-editor__actions">
            <button class="rank-order-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.rankOrderEditor.saving') : t('teacher.rankOrderEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.rankOrderEditor.leaveDialog.title')"
      :text="t('teacher.rankOrderEditor.leaveDialog.text')"
      :confirm-label="t('teacher.rankOrderEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.rankOrderEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_RANK_ORDER_ITEMS,
  QUIZ_TITLE_MAX_LENGTH,
  RANK_ORDER_ACTIVITY,
  RANK_ORDER_ITEM_TEXT_MAX_LENGTH,
  RANK_ORDER_LABEL_MAX_LENGTH,
  RANK_ORDER_PROMPT_MAX_LENGTH,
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
import { issueText } from './rankOrderErrors'
import { useRankOrderEditorStore } from './store'

const props = defineProps<{
  rankOrderId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useRankOrderEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const promptError = computed(() => fieldError('prompt'))
const startLabelError = computed(() => fieldError('startLabel'))
const endLabelError = computed(() => fieldError('endLabel'))
const itemsError = computed(() => fieldError('items'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const copyMessage = ref('')
const isLeaveOpen = ref(false)

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.rankOrderEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'imageUnavailable') return t('teacher.quizEditor.imageUnavailable')
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.rankOrderEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidItems.length === 0) return t('teacher.rankOrderEditor.invalid')
  return t('teacher.rankOrderEditor.invalidItems', { items: store.invalidItems.join(', ') })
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

function uploadItemImage(file: File): Promise<UploadedImage> {
  return authorizedRequest((accessToken) => imageApi.upload(file, accessToken))
}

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
  form.value?.querySelector<HTMLInputElement>(`#rank-order-text-${store.activity.items.length - 1}`)?.focus()
}

function onAiGenerated(result: AiGenerateResponse): void {
  if (result.kind !== RANK_ORDER_ACTIVITY) return
  store.applyInlineGenerated({
    title: result.title,
    prompt: result.prompt,
    startLabel: result.startLabel,
    endLabel: result.endLabel,
    items: result.items,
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
  if (props.rankOrderId === undefined) {
    if (store.id !== null) store.reset()
    return
  }
  if (store.handoverId === props.rankOrderId) {
    store.handoverId = null
    return
  }
  store.reset()
  await store.load(props.rankOrderId)
}

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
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
      await navigateTo(localePath(TEACHER_PATHS.rankorder.edit(store.id)), { replace: true })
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

.rank-order-editor__loading {
  margin: 24px 0;
  color: var(--color-text-muted);
  font-size: 16px;
}

.rank-order-editor__problem {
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

.rank-order-editor__soft-button {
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

.rank-order-editor__form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rank-order-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 8px;
  padding: 18px;
  border: 1px solid rgb(var(--rgb-green) / 0.35);
  border-radius: 22px;
  background: rgb(var(--rgb-green) / 0.1);
}

.rank-order-editor__saved-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.rank-order-editor__saved-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.45;
}

.rank-order-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rank-order-editor__saved-copy,
.rank-order-editor__saved-try,
.rank-order-editor__saved-link {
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

.rank-order-editor__saved-copy {
  background: var(--color-blue);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
    }
  }
}

.rank-order-editor__saved-try,
.rank-order-editor__saved-link {
  background: var(--color-white);
  color: var(--color-blue-dark);
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
}

.rank-order-editor__saved-copy-status {
  min-height: 1.3em;
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.rank-order-editor__label {
  font-size: 16px;
  font-weight: 700;
}

.rank-order-editor__title-input,
.rank-order-editor__input,
.rank-order-editor__textarea {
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

.rank-order-editor__textarea {
  min-height: 76px;
  resize: vertical;
  line-height: 1.45;
}

.rank-order-editor__labels-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rank-order-editor__label-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rank-order-editor__group-select {
  margin-top: 0;
}

.rank-order-editor__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.rank-order-editor__section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
}

.rank-order-editor__counter {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.rank-order-editor__hint {
  margin: -4px 0 4px;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.45;
}

.rank-order-editor__items {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rank-order-editor__item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 20px;
  @include card-surface;
}

.rank-order-editor__item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rank-order-editor__item-number {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-blue-dark);
}

.rank-order-editor__item-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.rank-order-editor__move {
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

.rank-order-editor__remove {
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

.rank-order-editor__sub-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.rank-order-editor__image-field {
  margin-top: 2px;
}

.rank-order-editor__add {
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

.rank-order-editor__limit {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.rank-order-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;

  @include desktop {
    gap: 0;
    margin-top: 0;
  }
}

.rank-order-editor__meta-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.rank-order-editor__settings-title {
  @include editor-settings-title;
}

.rank-order-editor__field-error,
.rank-order-editor__error-text {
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

.rank-order-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.rank-order-editor__actions {
  display: flex;
  justify-content: center;
}

.rank-order-editor__save {
  @include editor-save-button;
}
</style>
