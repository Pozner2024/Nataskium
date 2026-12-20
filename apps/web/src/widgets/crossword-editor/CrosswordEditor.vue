<template>
  <div class="crossword-editor">
    <EditorSkeleton v-if="store.loadStatus === 'loading'" :label="t('teacher.crosswordEditor.loading')" />

    <div v-else-if="store.loadStatus === 'notFound'" class="crossword-editor__state">
      <p>{{ t('teacher.crosswordEditor.notFound') }}</p>
      <NuxtLink class="crossword-editor__back" :to="localePath(TEACHER_PATHS.activities)">
        {{ t('teacher.crosswordEditor.toActivities') }}
      </NuxtLink>
    </div>

    <div v-else-if="store.loadStatus === 'error'" class="crossword-editor__state">
      <p>{{ t('teacher.crosswordEditor.loadError') }}</p>
      <button class="crossword-editor__retry" type="button" @click="retryLoad">
        {{ t('teacher.crosswordEditor.retry') }}
      </button>
    </div>

    <form v-else ref="form" class="crossword-editor__form" novalidate @submit.prevent="submit">
      <h1 class="crossword-editor__title">
        {{ props.crosswordId ? t('teacher.crosswordEditor.editHeading') : t('teacher.crosswordEditor.newHeading') }}
      </h1>

      <EditorWorkspace>
        <template #guide>
          <EditorCheatSheet kind="crossword" />
        </template>

        <template #notice>
          <div v-if="isSavedNoticeShown" ref="savedNotice" class="crossword-editor__saved" role="status">
            <p class="crossword-editor__saved-title">{{ t('teacher.crosswordEditor.saved') }}</p>
            <div class="crossword-editor__saved-actions">
              <button class="crossword-editor__saved-btn crossword-editor__saved-btn--primary" type="button" @click="copyShareLink">
                {{ t('teacher.crosswordEditor.copyLink') }}
              </button>
              <NuxtLink v-if="sharePath" class="crossword-editor__saved-btn" :to="sharePath">
                {{ t('teacher.crosswordEditor.openPlay') }}
              </NuxtLink>
              <NuxtLink class="crossword-editor__saved-btn" :to="localePath(TEACHER_PATHS.activities)">
                {{ t('teacher.crosswordEditor.toActivities') }}
              </NuxtLink>
            </div>
            <p v-if="copyMessage" class="crossword-editor__copy-status">{{ copyMessage }}</p>
          </div>
        </template>

        <template #meta>
          <div class="crossword-editor__field">
            <label class="crossword-editor__label" for="crossword-title">{{ t('teacher.crosswordEditor.titleLabel') }}</label>
            <input
              id="crossword-title"
              v-model="store.activity.title"
              class="crossword-editor__input"
              type="text"
              :maxlength="QUIZ_TITLE_MAX_LENGTH"
              :placeholder="t('teacher.crosswordEditor.titlePlaceholder')"
              :disabled="isSaving"
              :aria-invalid="titleError !== undefined"
              :aria-describedby="titleError ? 'crossword-title-error' : undefined"
            >
            <p v-if="titleError" id="crossword-title-error" class="crossword-editor__field-error" role="alert">{{ titleError }}</p>
          </div>

          <div class="crossword-editor__field">
            <GroupSelect
              :model-value="store.activity.group"
              :disabled="isSaving"
              :invalid="groupError !== undefined"
              plain
              @change="store.activity.group = $event"
            />
            <p v-if="groupError" id="quiz-group-error" class="crossword-editor__field-error" role="alert">{{ groupError }}</p>
          </div>
        </template>

        <template #main>
          <p class="crossword-editor__hint">{{ t('teacher.crosswordEditor.wordsHint') }}</p>

          <ol class="crossword-editor__list">
            <li
              v-for="(item, index) in store.activity.items"
              :key="itemKey(index)"
              class="crossword-editor__card"
              :class="{ 'crossword-editor__card--unconnected': store.unplacedIndexes.includes(index) }"
            >
              <div class="crossword-editor__card-head">
                <span class="crossword-editor__card-num">{{ t('teacher.crosswordEditor.wordTitle', { n: index + 1 }) }}</span>
                <button
                  v-if="store.canRemoveWord"
                  class="crossword-editor__remove"
                  type="button"
                  :disabled="isSaving"
                  @click="store.removeWord(index)"
                >
                  {{ t('teacher.crosswordEditor.removeWord') }}
                </button>
              </div>

              <div class="crossword-editor__subfields">
                <div class="crossword-editor__field">
                  <label class="crossword-editor__sublabel" :for="`cw-word-${index}`">
                    {{ t('teacher.crosswordEditor.wordLabel') }}
                  </label>
                  <input
                    :id="`cw-word-${index}`"
                    v-model="item.word"
                    class="crossword-editor__input"
                    type="text"
                    :maxlength="CROSSWORD_WORD_MAX_LENGTH"
                    :placeholder="t('teacher.crosswordEditor.wordPlaceholder')"
                    :disabled="isSaving"
                    :aria-invalid="fieldError(`items.${index}.word`) !== undefined"
                    :aria-describedby="fieldError(`items.${index}.word`) ? `cw-word-${index}-error` : undefined"
                    @input="scheduleLayoutRecompute"
                  >
                  <p
                    v-if="fieldError(`items.${index}.word`)"
                    :id="`cw-word-${index}-error`"
                    class="crossword-editor__field-error"
                    role="alert"
                  >
                    {{ fieldError(`items.${index}.word`) }}
                  </p>
                </div>

                <div class="crossword-editor__field">
                  <label class="crossword-editor__sublabel" :for="`cw-clue-${index}`">
                    {{ t('teacher.crosswordEditor.clueLabel') }}
                  </label>
                  <input
                    :id="`cw-clue-${index}`"
                    v-model="item.clue"
                    class="crossword-editor__input"
                    type="text"
                    :maxlength="CROSSWORD_CLUE_MAX_LENGTH"
                    :placeholder="t('teacher.crosswordEditor.cluePlaceholder')"
                    :disabled="isSaving"
                    :aria-invalid="fieldError(`items.${index}.clue`) !== undefined"
                    :aria-describedby="fieldError(`items.${index}.clue`) ? `cw-clue-${index}-error` : undefined"
                  >
                  <p
                    v-if="fieldError(`items.${index}.clue`)"
                    :id="`cw-clue-${index}-error`"
                    class="crossword-editor__field-error"
                    role="alert"
                  >
                    {{ fieldError(`items.${index}.clue`) }}
                  </p>
                </div>
              </div>
            </li>
          </ol>

          <p v-if="itemsError" class="crossword-editor__field-error" role="alert">{{ itemsError }}</p>

          <button
            class="crossword-editor__add"
            type="button"
            :disabled="!store.canAddWord || isSaving"
            @click="addWord"
          >
            {{ t('teacher.crosswordEditor.addWord') }}
          </button>
          <p v-if="!store.canAddWord" class="crossword-editor__limit">
            {{ t('teacher.crosswordEditor.maxReached', { max: MAX_CROSSWORD_WORDS }) }}
          </p>

          <AiInlineGenerator
            :kind="CROSSWORD_ACTIVITY"
            :max-count="remainingAiSlots"
            :disabled="isSaving"
            :run-authorized="authorizedRequest"
            @generated="onInlineGenerated"
          />

          <CrosswordPreviewGrid
            :layout="store.layout"
            :unplaced-indexes="store.unplacedIndexes"
            :disabled="isSaving"
            @rebuild="store.rebuildGrid()"
          />
        </template>

        <template #settings>
          <section class="crossword-editor__settings-section" aria-labelledby="crossword-settings-heading">
            <h2 id="crossword-settings-heading" class="crossword-editor__settings-title">
              {{ t('teacher.quizEditor.settings.title') }}
            </h2>
            <ActivitySettings
              ref="settings"
              :settings="store.activity"
              :disabled="isSaving"
              kind="crossword"
              compact
              @update="updateSettings"
            />
          </section>
        </template>

        <template #actions>
          <p v-if="errorMessage" class="crossword-editor__error-text" role="alert">{{ errorMessage }}</p>
          <p v-if="store.isDirty && !isSaving" class="crossword-editor__unsaved">{{ t('teacher.crosswordEditor.unsaved') }}</p>
          <div class="crossword-editor__actions">
            <button class="crossword-editor__save" type="submit" :disabled="isSaving">
              {{ isSaving ? t('teacher.crosswordEditor.saving') : t('teacher.crosswordEditor.save') }}
            </button>
          </div>
        </template>
      </EditorWorkspace>
    </form>

    <AppConfirmDialog
      v-model:open="isLeaveOpen"
      :title="t('teacher.crosswordEditor.leaveDialog.title')"
      :text="t('teacher.crosswordEditor.leaveDialog.text')"
      :confirm-label="t('teacher.crosswordEditor.leaveDialog.confirm')"
      :cancel-label="t('teacher.crosswordEditor.leaveDialog.cancel')"
      @confirm="answerLeave(true)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  CROSSWORD_ACTIVITY,
  CROSSWORD_CLUE_MAX_LENGTH,
  CROSSWORD_WORD_MAX_LENGTH,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_CROSSWORD_WORDS,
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
import CrosswordPreviewGrid from './components/CrosswordPreviewGrid.vue'
import { issueText } from './crosswordErrors'
import { useCrosswordEditorStore } from './store'

const LAYOUT_DEBOUNCE_MS = 250

const props = defineProps<{
  crosswordId?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const store = useCrosswordEditorStore()
const form = useTemplateRef<HTMLFormElement>('form')
const savedNotice = useTemplateRef<HTMLElement>('savedNotice')
const settings = useTemplateRef<{ validate: () => boolean }>('settings')

const isSaving = computed(() => store.saveStatus === 'saving')
const remainingAiSlots = computed(() => {
  const isAllBlank = store.activity.items.every((item) => item.word.trim() === '' && item.clue.trim() === '')
  return isAllBlank ? MAX_CROSSWORD_WORDS : Math.max(0, MAX_CROSSWORD_WORDS - store.activity.items.length)
})
const titleError = computed(() => fieldError('title'))
const groupError = computed(() => fieldError('group'))
const itemsError = computed(() => fieldError('items') ?? fieldError('words'))
const isSavedNoticeShown = computed(() => store.saveStatus === 'saved' && !store.isDirty)
const copyMessage = ref('')
const isLeaveOpen = ref(false)
let layoutTimer: ReturnType<typeof setTimeout> | null = null

const errorMessage = computed(() => {
  if (store.saveStatus === 'limitReached') return t('teacher.crosswordEditor.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  if (store.saveStatus === 'conflict') return t('teacher.editorSaveConflict')
  if (store.saveStatus === 'failed') return t('teacher.crosswordEditor.saveFailed')
  if (store.saveStatus !== 'invalid') return ''
  if (store.invalidWords.length === 0) return t('teacher.crosswordEditor.invalid')
  return t('teacher.crosswordEditor.invalidWords', { words: store.invalidWords.join(', ') })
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

const itemKeys = new WeakMap<object, number>()
let nextItemKey = 0

function itemKey(index: number): number {
  const item = store.activity.items[index]
  if (item === undefined) return index
  const raw = toRaw(item)
  let key = itemKeys.get(raw)
  if (key === undefined) {
    key = ++nextItemKey
    itemKeys.set(raw, key)
  }
  return key
}

const sharePath = computed(() => (store.shareToken === null ? null : `/play/${store.shareToken}`))

function updateSettings(patch: Partial<ActivitySettingsValue>): void {
  if (patch.showAnswers !== undefined) store.activity.showAnswers = patch.showAnswers
  if (patch.gradingScale !== undefined) store.activity.gradingScale = patch.gradingScale
  if (patch.customGradingScale !== undefined) store.activity.customGradingScale = patch.customGradingScale
  if (patch.timer !== undefined) store.activity.timer = patch.timer
  if (patch.hiddenFromLibrary !== undefined) store.activity.hiddenFromLibrary = patch.hiddenFromLibrary
  if (patch.introTheme !== undefined) store.activity.introTheme = patch.introTheme
}

function onInlineGenerated(result: AiGenerateResponse): void {
  if (result.kind !== CROSSWORD_ACTIVITY) return
  store.applyInlineGenerated({ title: result.title, items: result.items })
}

async function addWord(): Promise<void> {
  store.addWord()
  await nextTick()
  const idx = store.activity.items.length - 1
  const input = form.value?.querySelector<HTMLInputElement>(`#cw-word-${idx}`)
  input?.focus()
}

async function copyShareLink(): Promise<void> {
  if (store.shareToken === null) return
  try {
    await navigator.clipboard.writeText(playUrl(store.shareToken))
    copyMessage.value = t('teacher.crosswordEditor.linkCopied')
  } catch {
    copyMessage.value = t('teacher.crosswordEditor.copyFailed')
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
    const invalid = form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
    invalid?.focus()
    invalid?.scrollIntoView({ block: 'center' })
    return
  }
  if (!props.crosswordId && store.id !== null) {
    store.handoverId = store.id
    isHandingOver = true
    try {
      await navigateTo(localePath(TEACHER_PATHS.crossword.edit(store.id)), { replace: true })
    } catch (error) {
      isHandingOver = false
      store.handoverId = null
      throw error
    }
  }
}

function retryLoad(): void {
  if (props.crosswordId) void store.load(props.crosswordId)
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
  if (props.crosswordId) {
    if (store.handoverId === props.crosswordId && store.id === props.crosswordId) {
      store.handoverId = null
      return
    }
    store.reset()
    void store.load(props.crosswordId)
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

.crossword-editor {
  width: 100%;
}

.crossword-editor__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 40px 16px;
  text-align: center;
}

.crossword-editor__back,
.crossword-editor__retry {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 18px;
  border: 2px solid var(--color-blue);
  border-radius: 999px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.crossword-editor__form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.crossword-editor__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.25;
}

.crossword-editor__saved {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px solid rgb(var(--rgb-green) / 0.45);
  border-radius: 16px;
  background: rgb(var(--rgb-green) / 0.08);
}

.crossword-editor__saved-title {
  margin: 0;
  font-weight: 700;
}

.crossword-editor__saved-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.crossword-editor__saved-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 16px;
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
    border-color: var(--color-orange);
    background: var(--color-orange);
    color: var(--color-white);
  }
}

.crossword-editor__copy-status {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.crossword-editor__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.crossword-editor__label {
  font-size: 15px;
  font-weight: 700;
}

.crossword-editor__sublabel {
  color: var(--color-text-muted);
  font-size: 13px;
  font-weight: 600;
}

.crossword-editor__input {
  width: 100%;
  min-height: 46px;
  padding: 10px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: 12px;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: 16px;

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.crossword-editor__hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.4;
}

.crossword-editor__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.crossword-editor__card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: 16px;
  background: var(--color-white);
}

.crossword-editor__card--unconnected {
  border-color: var(--color-orange-dark);
}

.crossword-editor__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.crossword-editor__card-num {
  font-size: 14px;
  font-weight: 700;
}

.crossword-editor__remove {
  min-height: 36px;
  padding: 4px 12px;
  border: 0;
  border-radius: 999px;
  background: rgb(var(--rgb-orange) / 0.12);
  color: var(--color-text);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.crossword-editor__subfields {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include tablet {
    display: grid;
    grid-template-columns: minmax(180px, 1fr) 2fr;
    align-items: start;
    gap: 12px;
  }
}

.crossword-editor__add {
  min-height: 46px;
  padding: 10px 18px;
  border: 2px dashed var(--color-blue);
  border-radius: 14px;
  background: rgb(var(--rgb-blue) / 0.05);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
}

.crossword-editor__limit {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.crossword-editor__settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;

  @include desktop {
    gap: 0;
    margin-top: 0;
  }
}

.crossword-editor__settings-title {
  @include editor-settings-title;
}

.crossword-editor__field-error,
.crossword-editor__error-text {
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

.crossword-editor__unsaved {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.crossword-editor__actions {
  display: flex;
  justify-content: center;
}

.crossword-editor__save {
  @include editor-save-button;
}
</style>
