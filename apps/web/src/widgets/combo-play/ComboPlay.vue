<template>
  <section class="combo-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="combo-play__sr-only">{{ store.title }}</h1>
    <p class="combo-play__sr-only" role="status">{{ timer.announcement.value }}</p>
    <p class="combo-play__sr-only" aria-live="polite">{{ verdictText }}</p>

    <p v-if="store.status === 'loading'" class="combo-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="combo-play__status">
      <p class="combo-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'changed'" class="combo-play__status">
      <p class="combo-play__message" role="alert">{{ t('play.changed') }}</p>
      <button class="combo-play__button" type="button" @click="store.start()">{{ t('play.restart') }}</button>
    </div>

    <div v-else-if="store.status === 'failed'" class="combo-play__status">
      <p class="combo-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="combo-play__button" type="button" @click="store.retry()">{{ t('play.retry') }}</button>
    </div>

    <ComboResult v-else-if="store.phase === 'result'" />

    <div v-else-if="store.block !== null" class="combo-play__screen">
      <PlayTimerPortal>
        <PlayTimer :mode="store.timer.mode" />
      </PlayTimerPortal>

      <EntranceCard
        :swap-key="store.viewing"
        items=".combo-block-view__card, .combo-block-view__hint, .combo-block-view__option, .combo-block-view__tf-button, .combo-block-view__form, .combo-block-view__anagram-slots, .combo-block-view__anagram-bank, .combo-block-view__anagram > .combo-block-view__submit, .combo-ml-play__card, .combo-ml-play__choices, .combo-ml-play__submit, .combo-ro-play__prompt, .combo-ro-play__endpoint, .combo-ro-play__card, .combo-ro-play__submit"
        @entering="store.holdClock()"
        @landed="onLanded"
      >
        <ComboBlockView
          ref="card"
          :key="store.viewing"
          :block="store.block"
          :saved-answer="store.answers[store.viewing] ?? null"
          :check-state="store.checkState"
          :disabled="!store.canAnswer"
          @submit="onSubmit"
        />
      </EntranceCard>

      <div class="combo-play__counter" :class="{ 'combo-play__counter--waiting': !landed }">
        <button
          class="combo-play__arrow"
          type="button"
          :aria-label="t('play.shortAnswer.prevQuestion')"
          :disabled="!store.canPrev"
          @click="onArrow(store.prev, $event)"
        >
          ‹
        </button>
        <span class="combo-play__progress" aria-hidden="true">
          {{ store.viewing + 1 }} / {{ store.blocks.length }}
        </span>
        <span class="combo-play__sr-only">
          {{ t('play.shortAnswer.progress', { current: store.viewing + 1, total: store.blocks.length }) }}
        </span>
        <button
          class="combo-play__arrow"
          type="button"
          :aria-label="t('play.shortAnswer.nextQuestion')"
          :disabled="!store.canForward"
          @click="onArrow(store.forward, $event)"
        >
          ›
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, useTemplateRef, watch } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayComboAnswer, PlayComboCheckResponse, PlayComboResponse } from '@/entities/combo'
import {
  EntranceCard,
  keepArrowFocus,
  PLAY_TIMER_KEY,
  PlayTimer,
  PlayTimerPortal,
  usePlayerPause,
  usePlayerScrollRelease,
  usePlayerSound,
} from '@/features/play-session'
import type { PlaySource } from '@/shared'
import ComboBlockView from './components/ComboBlockView.vue'
import ComboResult from './components/ComboResult.vue'
import { isCheckCorrect, useComboPlayStore } from './store'
import { useComboPlayTimer } from './useComboPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayComboResponse }>()

const { t } = useI18n()
const store = useComboPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)
const card = useTemplateRef<{ focus: () => void }>('card')
const landed = ref(false)

const timer = useComboPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

const playSound = usePlayerSound()

function onSubmit(answer: PlayComboAnswer): void {
  playSound('select')
  void store.submit(answer)
}

watch(
  () => store.checkState,
  (state) => {
    if (state === null || store.viewing !== store.current) return
    playSound(isCheckCorrect(state, store.answers[store.viewing] ?? null) ? 'correct' : 'wrong')
  },
)

const verdictText = computed(() => {
  const state = store.checkState
  if (state === null || store.viewing !== store.current || store.phase === 'result') return ''
  if (isCheckCorrect(state, store.answers[store.viewing] ?? null)) return t('play.shortAnswer.verdictCorrect')
  const verdict = t('play.shortAnswer.verdictWrong')
  const answer = rightAnswer(state)
  return answer === null ? verdict : `${verdict}. ${t('play.shortAnswer.correctAnswer', { answer })}`
})

// Верные варианты викторины и «Да/нет» названы на самих кнопках
function rightAnswer(state: PlayComboCheckResponse): string | null {
  if (state.kind === 'shortanswer') return state.correctAnswer
  if (state.kind === 'anagram') return state.rightWord
  if (state.kind === 'rankorder') return state.correctOrder.join(', ')
  if (state.kind === 'missingletters') return state.correctAnswers.join(', ')
  return null
}

async function moveFocus(): Promise<void> {
  await nextTick()
  if (!landed.value || store.busy || store.status !== 'ready' || store.phase === 'result') return
  card.value?.focus()
}

function onArrow(move: () => void, event: Event): void {
  move()
  void keepArrowFocus(event)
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
watch(() => [store.current, store.phase, store.busy, store.advancing, store.status], moveFocus)
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.combo-play {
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

.combo-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.combo-play__loading {
  margin: 48px 0 0;
  color: var(--g-muted);
  text-align: center;
}

.combo-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  text-align: center;
}

.combo-play__message {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
}

.combo-play__button {
  @include play-secondary;
}

.combo-play__screen {
  display: flex;
  flex: none;
  flex-direction: column;
  margin-block: auto;
}

.combo-play__counter {
  display: flex;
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

.combo-play__arrow {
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
  cursor: pointer;

  @include play-arrow-tap-area;

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.combo-play__progress {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 700;
}
</style>
