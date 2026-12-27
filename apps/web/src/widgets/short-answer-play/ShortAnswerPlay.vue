<template>
  <section class="short-answer-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="short-answer-play__sr-only">{{ store.title }}</h1>
    <p class="short-answer-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="short-answer-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="short-answer-play__status">
      <p class="short-answer-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'changed'" class="short-answer-play__status">
      <p class="short-answer-play__message" role="alert">{{ t('play.changed') }}</p>
      <button class="short-answer-play__button" type="button" @click="store.start()">{{ t('play.restart') }}</button>
    </div>

    <div v-else-if="store.status === 'failed'" class="short-answer-play__status">
      <p class="short-answer-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="short-answer-play__button" type="button" @click="store.retry()">{{ t('play.retry') }}</button>
    </div>

    <ShortAnswerResult v-else-if="store.phase === 'result'" />

    <div v-else-if="store.question !== null" class="short-answer-play__screen">
      <PlayTimerPortal>
        <PlayTimer :mode="store.timer.mode" />
      </PlayTimerPortal>

      <EntranceCard
        :swap-key="store.viewing"
        items=".short-answer-question__card, .short-answer-question__form"
        @entering="store.holdClock()"
        @landed="onLanded"
      >
        <p class="short-answer-play__live" aria-live="polite">{{ verdictText }}</p>

        <ShortAnswerQuestion
          ref="card"
          :key="store.viewing"
          :text="store.question.text"
          :image-url="store.question.imageUrl"
          :saved-answer="store.answers[store.viewing] ?? null"
          :check-state="store.checkState"
          :disabled="!store.canAnswer"
          @submit="onSubmit"
        />
      </EntranceCard>

      <div class="short-answer-play__counter" :class="{ 'short-answer-play__counter--waiting': !landed }">
        <button
          ref="prevArrow"
          class="short-answer-play__arrow"
          type="button"
          :aria-label="t('play.shortAnswer.prevQuestion')"
          :disabled="!store.canPrev"
          @click="onArrow(store.prev, $event)"
        >
          ‹
        </button>
        <span class="short-answer-play__progress" aria-hidden="true">
          {{ store.viewing + 1 }} / {{ store.questions.length }}
        </span>
        <span class="short-answer-play__sr-only">
          {{ t('play.shortAnswer.progress', { current: store.viewing + 1, total: store.questions.length }) }}
        </span>
        <button
          ref="nextArrow"
          class="short-answer-play__arrow"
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
import type { PlayShortAnswerResponse } from '@/entities/short-answer'
import {
  EntranceCard,
  PLAY_TIMER_KEY,
  PlayTimer,
  PlayTimerPortal,
  usePlayerPause,
  usePlayerScrollRelease,
  usePlayerSound,
} from '@/features/play-session'
import { isDialogOpen, type PlaySource } from '@/shared'
import ShortAnswerQuestion from './components/ShortAnswerQuestion.vue'
import ShortAnswerResult from './components/ShortAnswerResult.vue'
import { useShortAnswerPlayStore } from './store'
import { useShortAnswerPlayTimer } from './useShortAnswerPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayShortAnswerResponse }>()

const { t } = useI18n()
const store = useShortAnswerPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)
const card = useTemplateRef<{ focus: () => void }>('card')
const prevArrow = useTemplateRef<HTMLButtonElement>('prevArrow')
const nextArrow = useTemplateRef<HTMLButtonElement>('nextArrow')
const landed = ref(false)

const timer = useShortAnswerPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

const playSound = usePlayerSound()

function onSubmit(answer: string): void {
  playSound('select')
  void store.submit(answer)
}

watch(
  () => store.checkState,
  (state) => {
    if (state === null || store.viewing !== store.current) return
    playSound(state.correct ? 'correct' : 'wrong')
  },
)

const verdictText = computed(() => {
  const state = store.checkState
  if (state === null || store.viewing !== store.current) return ''
  if (state.correct) return t('play.shortAnswer.verdictCorrect')
  return `${t('play.shortAnswer.verdictWrong')} ${t('play.shortAnswer.correctAnswer', { answer: state.correctAnswer })}`
})

async function moveFocus(): Promise<void> {
  await nextTick()
  if (!landed.value || store.busy || store.status !== 'ready' || store.phase === 'result') return
  card.value?.focus()
}

async function keepArrowFocus(used: HTMLElement | null): Promise<void> {
  await nextTick()
  const arrows = [prevArrow.value, nextArrow.value]
  const active = used ?? arrows.find((arrow) => arrow === document.activeElement)
  if (!(active instanceof HTMLButtonElement)) return
  if (!active.disabled) {
    if (document.activeElement !== active) active.focus()
    return
  }
  const other = arrows.find((arrow) => arrow !== active && arrow?.disabled === false)
  if (other) other.focus()
  else card.value?.focus()
}

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  void moveFocus()
}

function onArrow(navigate: () => void, event: Event): void {
  navigate()
  void keepArrowFocus(event.currentTarget instanceof HTMLElement ? event.currentTarget : null)
}

const TYPING_SELECTOR = 'input, textarea, select, [contenteditable]'

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || isDialogOpen()) return
  if (event.target instanceof Element && event.target.closest(TYPING_SELECTOR)) return
  if (event.key === 'ArrowLeft') store.prev()
  else store.forward()
  void keepArrowFocus(null)
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  void store.start(props.source, props.initial)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  store.dispose()
})
watch(() => [store.current, store.phase, store.busy, store.advancing, store.status], moveFocus)
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.short-answer-play {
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

.short-answer-play__sr-only,
.short-answer-play__live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.short-answer-play__loading {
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
    animation: short-answer-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes short-answer-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.short-answer-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.short-answer-play__message {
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

.short-answer-play__button {
  @include play-secondary;
}

.short-answer-play__screen {
  display: flex;
  flex: none;
  flex-direction: column;
  margin-block: auto;
}

.short-answer-play__counter {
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

.short-answer-play__arrow {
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

.short-answer-play__progress {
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
