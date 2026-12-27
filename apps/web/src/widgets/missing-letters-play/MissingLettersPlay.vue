<template>
  <section class="missing-letters-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="missing-letters-play__sr-only">{{ store.title }}</h1>
    <p class="missing-letters-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="missing-letters-play__loading" role="status">
      {{ t('play.loading') }}
    </p>

    <div v-else-if="store.status === 'notFound'" class="missing-letters-play__status">
      <p class="missing-letters-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'changed'" class="missing-letters-play__status">
      <p class="missing-letters-play__message" role="alert">{{ t('play.changed') }}</p>
      <button class="missing-letters-play__button" type="button" @click="store.start()">
        {{ t('play.restart') }}
      </button>
    </div>

    <div v-else-if="store.status === 'failed'" class="missing-letters-play__status">
      <p class="missing-letters-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="missing-letters-play__button" type="button" @click="store.retry()">
        {{ t('play.retry') }}
      </button>
    </div>

    <MissingLettersResult v-else-if="store.phase === 'result'" />

    <div v-else-if="store.format === 'words' && store.currentWord !== null" class="missing-letters-play__screen">
      <PlayTimerPortal>
        <PlayTimer :mode="store.timer.mode" />
      </PlayTimerPortal>

      <EntranceCard
        :swap-key="store.viewing"
        items=".words-play-stage__card, .words-play-stage__choices, .words-play-stage__actions"
        @entering="store.holdClock()"
        @landed="onLanded"
      >
        <WordsPlayStage
          ref="wordsStage"
          :key="store.viewing"
          :item="store.currentWord"
          :answer-mode="store.answerMode"
          :answers="store.currentWordAnswers"
          :check-state="store.currentCheckState"
          :show-answers="store.showAnswers"
          :is-last="store.isLastWord"
          :can-answer="store.canAnswerCurrentWord"
          :can-advance="store.canAdvanceWord"
          :advancing="store.advancing"
          :busy="store.busy"
          @update-answer="store.setWordGapAnswer"
          @select-option="playSound('select')"
          @submit="onSubmitWord"
          @advance="store.advanceWord()"
        />
      </EntranceCard>

      <div class="missing-letters-play__counter" :class="{ 'missing-letters-play__counter--waiting': !landed }">
        <button
          class="missing-letters-play__arrow"
          type="button"
          :aria-label="t('missingLettersPlay.prevWord')"
          :disabled="!store.canPrev"
          @click="store.prev()"
        >
          ‹
        </button>
        <span class="missing-letters-play__progress" aria-hidden="true">
          {{ store.viewing + 1 }} / {{ store.words.length }}
        </span>
        <span class="missing-letters-play__sr-only">
          {{ t('missingLettersPlay.wordProgress', { current: store.viewing + 1, total: store.words.length }) }}
        </span>
        <button
          class="missing-letters-play__arrow"
          type="button"
          :aria-label="t('missingLettersPlay.nextWord')"
          :disabled="!store.canForward"
          @click="store.forward()"
        >
          ›
        </button>
      </div>
    </div>

    <div v-else-if="store.format === 'text'" class="missing-letters-play__screen">
      <PlayTimerPortal>
        <PlayTimer :mode="store.timer.mode" />
      </PlayTimerPortal>

      <TextPlayStage
        ref="textStage"
        :segments="store.textSegments"
        :choices="store.textChoices"
        :answer-mode="store.answerMode"
        :answers="store.textAnswers"
        :filled-count="store.filledTextGapsCount"
        :total-gaps="store.totalTextGapsCount"
        :can-answer="store.canAnswerText"
        :busy="store.busy"
        @update-answer="store.setTextGapAnswer"
        @select-option="playSound('select')"
        @submit="onSubmitText"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, provide, ref, useTemplateRef, watch } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayMissingLettersResponse } from '@/entities/missing-letters'
import {
  EntranceCard,
  PLAY_TIMER_KEY,
  PlayTimer,
  PlayTimerPortal,
  usePlayerPause,
  usePlayerScrollRelease,
  usePlayerSound,
} from '@/features/play-session'
import type { PlaySource } from '@/shared'
import MissingLettersResult from './components/MissingLettersResult.vue'
import TextPlayStage from './components/TextPlayStage.vue'
import WordsPlayStage from './components/WordsPlayStage.vue'
import { useMissingLettersPlayStore } from './store'
import { useMissingLettersPlayTimer } from './useMissingLettersPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayMissingLettersResponse }>()

const { t } = useI18n()
const store = useMissingLettersPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)
const wordsStage = useTemplateRef<{ focus: () => void }>('wordsStage')
const textStage = useTemplateRef<{ focus: () => void }>('textStage')
const landed = ref(false)

const timer = useMissingLettersPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result' || store.format === 'text')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

const playSound = usePlayerSound()

function onSubmitWord(): void {
  if (store.answerMode === 'keyboard') playSound('select')
  void store.submitWord()
}

function onSubmitText(): void {
  playSound('select')
  void store.submitText()
}

watch(
  () => store.currentCheckState,
  (state) => {
    if (state === null || store.viewing !== store.current) return
    playSound(state.results.every(Boolean) ? 'correct' : 'wrong')
  },
)

async function moveFocus(): Promise<void> {
  await nextTick()
  if (store.busy || store.status !== 'ready' || store.phase === 'result') return
  if (store.format === 'words' && landed.value) {
    wordsStage.value?.focus()
  } else if (store.format === 'text') {
    textStage.value?.focus()
  }
}

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  void moveFocus()
}

onMounted(() => {
  void store.start(props.source, props.initial)
})

onBeforeUnmount(() => {
  store.dispose()
})

watch(() => [store.current, store.phase, store.status], moveFocus)
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.missing-letters-play {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  min-height: 100%;
  margin: 0 auto;
  padding: 8px var(--gutter) 24px;
  color: var(--g-text);

  @include tablet {
    max-width: 760px;
    padding: 16px 0 24px;
  }

  @include desktop {
    max-width: 1000px;
  }

  :fullscreen & {
    @include desktop {
      max-width: 1180px;
    }
  }
}

.missing-letters-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.missing-letters-play__loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 48px 0 0;
  color: var(--g-muted);
  font-weight: 500;

  &::before {
    content: '';
    width: 36px;
    height: 36px;
    border: 4px solid var(--g-surface);
    border-top-color: var(--g-accent);
    border-radius: 50%;
    animation: missing-letters-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes missing-letters-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.missing-letters-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.missing-letters-play__message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 700;
    line-height: 1;
  }
}

.missing-letters-play__button {
  @include play-secondary;
}

.missing-letters-play__screen {
  display: flex;
  flex: none;
  flex-direction: column;
  margin-block: auto;
}

.missing-letters-play__counter {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 20px;
  transition: opacity 0.3s ease;

  &--waiting {
    visibility: hidden;
    opacity: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

.missing-letters-play__arrow {
  position: relative;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0 0 3px;
  border: 0;
  border-radius: 50%;
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  @include play-arrow-tap-area;

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.missing-letters-play__progress {
  flex: none;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}
</style>
