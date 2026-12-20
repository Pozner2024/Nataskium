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
  </div>
</template>

<script setup lang="ts">
import { newActivityPath } from '@nataskium/shared/routes'
import { ANAGRAM_ACTIVITY, COMBO_ACTIVITY, CROSSWORD_ACTIVITY, FILL_BLANKS_ACTIVITY, FLIP_PAIRS_ACTIVITY, GROUP_SORT_ACTIVITY, MATCHING_ACTIVITY, MISSING_LETTERS_ACTIVITY, QUIZ_ACTIVITY, RANK_ORDER_ACTIVITY, SHORT_ANSWER_ACTIVITY, TRUE_FALSE_ACTIVITY, WORD_SEARCH_ACTIVITY } from '@nataskium/shared/schemas'
import { navigateTo, useI18n, useLocalePath, useSeoMeta } from '#imports'
import { AiActivityForm, CreateModeSwitch, type AiFormGeneratedPayload } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { EditorCheatSheetsToggle, EditorTopBar } from '@/shared'
import { useAnagramEditorStore } from '@/widgets/anagram-editor'
import { useComboEditorStore } from '@/widgets/combo-editor'
import { useCrosswordEditorStore } from '@/widgets/crossword-editor'
import { useFillBlanksEditorStore } from '@/widgets/fill-blanks-editor'
import { useFlipPairsEditorStore } from '@/widgets/flip-pairs-editor'
import { useGroupSortEditorStore } from '@/widgets/group-sort-editor'
import { useMatchingEditorStore } from '@/widgets/matching-editor'
import { useMissingLettersEditorStore } from '@/widgets/missing-letters-editor'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import { useRankOrderEditorStore } from '@/widgets/rank-order-editor'
import { useShortAnswerEditorStore } from '@/widgets/short-answer-editor'
import { useTrueFalseEditorStore } from '@/widgets/true-false-editor'
import { useWordSearchEditorStore } from '@/widgets/word-search-editor'

const { t } = useI18n()
const localePath = useLocalePath()
const quizEditorStore = useQuizEditorStore()
const matchingEditorStore = useMatchingEditorStore()
const trueFalseEditorStore = useTrueFalseEditorStore()
const fillBlanksEditorStore = useFillBlanksEditorStore()
const groupSortEditorStore = useGroupSortEditorStore()
const anagramEditorStore = useAnagramEditorStore()
const flipPairsEditorStore = useFlipPairsEditorStore()
const crosswordEditorStore = useCrosswordEditorStore()
const wordSearchEditorStore = useWordSearchEditorStore()
const rankOrderEditorStore = useRankOrderEditorStore()
const shortAnswerEditorStore = useShortAnswerEditorStore()
const missingLettersEditorStore = useMissingLettersEditorStore()
const comboEditorStore = useComboEditorStore()

useSeoMeta({ title: () => t('aiForm.pageTitle'), robots: 'noindex, nofollow' })

async function onGenerated({ result, settings }: AiFormGeneratedPayload): Promise<void> {
  const sharedSettings = {
    hiddenFromLibrary: settings.hiddenFromLibrary,
    title: result.title,
    showAnswers: settings.showAnswers,
    gradingScale: settings.gradingScale,
    timer: settings.timer,
    introTheme: settings.introTheme,
  }

  if (result.kind === QUIZ_ACTIVITY) {
    quizEditorStore.applyGeneratedDraft({ ...sharedSettings, questions: result.questions })
  } else if (result.kind === MATCHING_ACTIVITY) {
    matchingEditorStore.applyGeneratedDraft({ ...sharedSettings, pairs: result.pairs })
  } else if (result.kind === TRUE_FALSE_ACTIVITY) {
    trueFalseEditorStore.applyGeneratedDraft({ ...sharedSettings, items: result.items })
  } else if (result.kind === FILL_BLANKS_ACTIVITY) {
    fillBlanksEditorStore.applyGeneratedDraft({
      ...sharedSettings,
      segments: result.content.segments,
      blanks: result.content.blanks,
    })
  } else if (result.kind === GROUP_SORT_ACTIVITY) {
    groupSortEditorStore.applyGeneratedDraft({
      ...sharedSettings,
      groups: result.groups,
    })
  } else if (result.kind === ANAGRAM_ACTIVITY) {
    anagramEditorStore.applyGeneratedDraft({
      ...sharedSettings,
      items: result.items,
    })
  } else if (result.kind === FLIP_PAIRS_ACTIVITY) {
    flipPairsEditorStore.applyGeneratedDraft({
      hiddenFromLibrary: settings.hiddenFromLibrary,
      title: result.title,
      timer: settings.timer,
      introTheme: settings.introTheme,
      cards: result.cards,
    })
  } else if (result.kind === CROSSWORD_ACTIVITY) {
    crosswordEditorStore.applyGeneratedDraft({
      title: result.title,
      items: result.items,
    })
    crosswordEditorStore.activity.showAnswers = settings.showAnswers
    crosswordEditorStore.activity.hiddenFromLibrary = settings.hiddenFromLibrary
    crosswordEditorStore.activity.gradingScale = settings.gradingScale
    crosswordEditorStore.activity.timer = settings.timer
    crosswordEditorStore.activity.introTheme = settings.introTheme
  } else if (result.kind === WORD_SEARCH_ACTIVITY) {
    wordSearchEditorStore.applyGeneratedDraft({
      title: result.title,
      words: result.words,
    })
    wordSearchEditorStore.activity.showAnswers = settings.showAnswers
    wordSearchEditorStore.activity.hiddenFromLibrary = settings.hiddenFromLibrary
    wordSearchEditorStore.activity.gradingScale = settings.gradingScale
    wordSearchEditorStore.activity.timer = settings.timer
    wordSearchEditorStore.activity.introTheme = settings.introTheme
  } else if (result.kind === RANK_ORDER_ACTIVITY) {
    rankOrderEditorStore.applyGeneratedDraft({
      hiddenFromLibrary: settings.hiddenFromLibrary,
      title: result.title,
      prompt: result.prompt,
      startLabel: result.startLabel,
      endLabel: result.endLabel,
      timer: settings.timer,
      introTheme: settings.introTheme,
      items: result.items,
    })
  } else if (result.kind === SHORT_ANSWER_ACTIVITY) {
    shortAnswerEditorStore.applyGeneratedDraft({
      ...sharedSettings,
      questions: result.questions,
    })
  } else if (result.kind === MISSING_LETTERS_ACTIVITY) {
    missingLettersEditorStore.applyGeneratedDraft({
      ...sharedSettings,
      content: result.content,
    })
  } else if (result.kind === COMBO_ACTIVITY) {
    comboEditorStore.applyGeneratedDraft({
      ...sharedSettings,
      blocks: result.blocks,
    })
  }

  await navigateTo(localePath(newActivityPath(result.kind)))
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
  font-size: 15px;
  line-height: 1.4;
  text-wrap: balance;
}
</style>
