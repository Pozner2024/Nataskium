<template>
  <div class="teacher-ai-page">
    <EditorTopBar />
    <h1 class="teacher-ai-page__title">{{ t('aiForm.pageTitle') }}</h1>
    <CreateModeSwitch mode="ai" />
    <div class="teacher-ai-page__cheat-sheets">
      <p id="ai-cheat-sheets-hint" class="teacher-ai-page__hint">{{ t('teacher.create.cheatSheetsHint') }}</p>
      <EditorCheatSheetsToggle described-by="ai-cheat-sheets-hint" />
    </div>
    <AiActivityForm :run-authorized="authorizedRequest" @generated="onGenerated" />
    <div v-if="loadError" class="teacher-ai-page__error" role="alert">
      <p class="teacher-ai-page__error-text">{{ t('aiForm.errors.network') }}</p>
      <button
        ref="retryButton"
        class="teacher-ai-page__retry"
        type="button"
        :disabled="isOpeningEditor"
        @click="retryOpenEditor"
      >
        {{ t('play.retry') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { newActivityPath } from '@nataskium/shared/routes'
import { ANAGRAM_ACTIVITY, COMBO_ACTIVITY, CROSSWORD_ACTIVITY, FILL_BLANKS_ACTIVITY, FLIP_PAIRS_ACTIVITY, GROUP_SORT_ACTIVITY, MATCHING_ACTIVITY, MISSING_LETTERS_ACTIVITY, QUIZ_ACTIVITY, RANK_ORDER_ACTIVITY, SHORT_ANSWER_ACTIVITY, TRUE_FALSE_ACTIVITY, WORD_SEARCH_ACTIVITY } from '@nataskium/shared/schemas'
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { navigateTo, useI18n, useLocalePath, useSeoMeta } from '#imports'
import { AiActivityForm, CreateModeSwitch, type AiFormGeneratedPayload } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { assertNever } from '@/shared'
import { EditorCheatSheetsToggle, EditorTopBar } from '@/shared/editor'

const { t } = useI18n()
const localePath = useLocalePath()
const loadError = ref(false)
const isOpeningEditor = ref(false)
const retryButton = ref<HTMLButtonElement | null>(null)
let pendingPayload: AiFormGeneratedPayload | null = null
let unmounted = false

onBeforeUnmount(() => {
  unmounted = true
})

useSeoMeta({ title: () => t('aiForm.pageTitle'), robots: 'noindex, nofollow' })

async function applyGeneratedDraft(payload: AiFormGeneratedPayload): Promise<boolean> {
  const { result, settings } = payload
  const sharedSettings = {
    hiddenFromLibrary: settings.hiddenFromLibrary,
    title: result.title,
    showAnswers: settings.showAnswers,
    gradingScale: settings.gradingScale,
    timer: settings.timer,
    introTheme: settings.introTheme,
  }

  switch (result.kind) {
    case QUIZ_ACTIVITY: {
      const { useQuizEditorStore } = await import('@/widgets/quiz-editor')
      if (unmounted) return false
      useQuizEditorStore().applyGeneratedDraft({ ...sharedSettings, questions: result.questions })
      return true
    }
    case MATCHING_ACTIVITY: {
      const { useMatchingEditorStore } = await import('@/widgets/matching-editor')
      if (unmounted) return false
      useMatchingEditorStore().applyGeneratedDraft({ ...sharedSettings, pairs: result.pairs })
      return true
    }
    case TRUE_FALSE_ACTIVITY: {
      const { useTrueFalseEditorStore } = await import('@/widgets/true-false-editor')
      if (unmounted) return false
      useTrueFalseEditorStore().applyGeneratedDraft({ ...sharedSettings, items: result.items })
      return true
    }
    case FILL_BLANKS_ACTIVITY: {
      const { useFillBlanksEditorStore } = await import('@/widgets/fill-blanks-editor')
      if (unmounted) return false
      useFillBlanksEditorStore().applyGeneratedDraft({
        ...sharedSettings,
        segments: result.content.segments,
        blanks: result.content.blanks,
      })
      return true
    }
    case GROUP_SORT_ACTIVITY: {
      const { useGroupSortEditorStore } = await import('@/widgets/group-sort-editor')
      if (unmounted) return false
      useGroupSortEditorStore().applyGeneratedDraft({
        ...sharedSettings,
        groups: result.groups,
      })
      return true
    }
    case ANAGRAM_ACTIVITY: {
      const { useAnagramEditorStore } = await import('@/widgets/anagram-editor')
      if (unmounted) return false
      useAnagramEditorStore().applyGeneratedDraft({
        ...sharedSettings,
        items: result.items,
      })
      return true
    }
    case FLIP_PAIRS_ACTIVITY: {
      const { useFlipPairsEditorStore } = await import('@/widgets/flip-pairs-editor')
      if (unmounted) return false
      useFlipPairsEditorStore().applyGeneratedDraft({
        hiddenFromLibrary: settings.hiddenFromLibrary,
        title: result.title,
        timer: settings.timer,
        introTheme: settings.introTheme,
        cards: result.cards,
      })
      return true
    }
    case CROSSWORD_ACTIVITY: {
      const { useCrosswordEditorStore } = await import('@/widgets/crossword-editor')
      if (unmounted) return false
      const store = useCrosswordEditorStore()
      store.applyGeneratedDraft({
        title: result.title,
        items: result.items,
      })
      store.activity.showAnswers = settings.showAnswers
      store.activity.hiddenFromLibrary = settings.hiddenFromLibrary
      store.activity.gradingScale = settings.gradingScale
      store.activity.timer = settings.timer
      store.activity.introTheme = settings.introTheme
      return true
    }
    case WORD_SEARCH_ACTIVITY: {
      const { useWordSearchEditorStore } = await import('@/widgets/word-search-editor')
      if (unmounted) return false
      const store = useWordSearchEditorStore()
      store.applyGeneratedDraft({
        title: result.title,
        words: result.words,
      })
      store.activity.showAnswers = settings.showAnswers
      store.activity.hiddenFromLibrary = settings.hiddenFromLibrary
      store.activity.gradingScale = settings.gradingScale
      store.activity.timer = settings.timer
      store.activity.introTheme = settings.introTheme
      return true
    }
    case RANK_ORDER_ACTIVITY: {
      const { useRankOrderEditorStore } = await import('@/widgets/rank-order-editor')
      if (unmounted) return false
      useRankOrderEditorStore().applyGeneratedDraft({
        hiddenFromLibrary: settings.hiddenFromLibrary,
        title: result.title,
        prompt: result.prompt,
        startLabel: result.startLabel,
        endLabel: result.endLabel,
        timer: settings.timer,
        introTheme: settings.introTheme,
        items: result.items,
      })
      return true
    }
    case SHORT_ANSWER_ACTIVITY: {
      const { useShortAnswerEditorStore } = await import('@/widgets/short-answer-editor')
      if (unmounted) return false
      useShortAnswerEditorStore().applyGeneratedDraft({
        ...sharedSettings,
        questions: result.questions,
      })
      return true
    }
    case MISSING_LETTERS_ACTIVITY: {
      const { useMissingLettersEditorStore } = await import('@/widgets/missing-letters-editor')
      if (unmounted) return false
      useMissingLettersEditorStore().applyGeneratedDraft({
        ...sharedSettings,
        content: result.content,
      })
      return true
    }
    case COMBO_ACTIVITY: {
      const { useComboEditorStore } = await import('@/widgets/combo-editor')
      if (unmounted) return false
      useComboEditorStore().applyGeneratedDraft({
        ...sharedSettings,
        blocks: result.blocks,
      })
      return true
    }
    default:
      return assertNever(result)
  }
}

async function onGenerated(payload: AiFormGeneratedPayload): Promise<void> {
  if (isOpeningEditor.value) return
  isOpeningEditor.value = true
  loadError.value = false
  pendingPayload = payload
  try {
    const applied = await applyGeneratedDraft(payload)
    if (!applied || unmounted) return
    await navigateTo(localePath(newActivityPath(payload.result.kind)))
    pendingPayload = null
  } catch {
    isOpeningEditor.value = false
    if (!unmounted) {
      loadError.value = true
      await nextTick()
      retryButton.value?.scrollIntoView?.({ block: 'nearest' })
      retryButton.value?.focus()
    }
  } finally {
    isOpeningEditor.value = false
  }
}

async function retryOpenEditor(): Promise<void> {
  if (pendingPayload === null) return
  await onGenerated(pendingPayload)
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.teacher-ai-page {
  @include editor-column;
}

.teacher-ai-page__title {
  @include section-title;
}

.teacher-ai-page__cheat-sheets {
  display: grid;
  gap: 8px;
}

.teacher-ai-page__hint {
  margin: 0;
  font-size: var(--text-m);
  line-height: 1.4;
  text-wrap: balance;
}

.teacher-ai-page__error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
}

.teacher-ai-page__error-text {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 1.4;
}

.teacher-ai-page__retry {
  min-height: 44px;
  padding: 8px 18px;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-blue-action);
  color: var(--color-white);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: var(--color-blue-dark);
    }
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
