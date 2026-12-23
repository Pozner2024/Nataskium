<template>
  <section class="puzzle-play">
    <img
      v-if="imageState === 'loading'"
      :src="initial.imageUrl"
      hidden
      alt=""
      @load="imageState = 'ready'"
      @error="imageState = 'failed'"
    >
    <p v-if="imageState === 'loading'" role="status">{{ t('play.loading') }}</p>
    <div v-else-if="imageState === 'failed'" class="puzzle-play__problem">
      <p role="alert">{{ t('play.imageFailed') }}</p>
      <button class="puzzle-play__retry" type="button" @click="imageState = 'loading'">{{ t('play.retry') }}</button>
    </div>

    <div v-else-if="finished" class="puzzle-play__result">
      <h1 ref="heading" class="puzzle-play__heading" tabindex="-1">
        {{ timedOut ? t('puzzlePlay.timedOut') : t('puzzlePlay.finished') }}
      </h1>
      <img v-if="!timedOut" class="puzzle-play__picture" :src="initial.imageUrl" :alt="initial.title">
      <p v-if="initial.timer.mode !== 'none'">
        {{ t('play.timer.elapsed', { time: formatClock(elapsedSeconds ?? 0) }) }}
      </p>
      <button class="puzzle-play__again" type="button" @click="restart">{{ t('play.again') }}</button>
    </div>

    <template v-else>
      <PlayTimerPortal v-if="initial.timer.mode !== 'none'">
        <PlayTimer :mode="initial.timer.mode" />
      </PlayTimerPortal>
      <p class="puzzle-play__sr-only" role="status">{{ clock.announcement.value }}</p>
      <EntranceCard class="puzzle-play__card" items=".puzzle-board__piece" @landed="start">
        <PuzzleBoard :initial="initial" :active="startedAt !== null" @complete="finish()" />
      </EntranceCard>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { PlayPuzzleResponse } from '@nataskium/shared/schemas'
import { computed, nextTick, provide, ref, useTemplateRef } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import {
  EntranceCard,
  PLAY_TIMER_KEY,
  PlayTimer,
  PlayTimerPortal,
  formatClock,
  usePlayerPause,
  usePlayerScrollRelease,
  usePlayTimer,
} from '@/features/play-session'
import { focusInPlace } from '@/shared'
import PuzzleBoard from './PuzzleBoard.vue'

const MS_PER_SECOND = 1000
const props = defineProps<{ initial: PlayPuzzleResponse }>()
const { t } = useI18n()
const imageState = ref<'loading' | 'ready' | 'failed'>('loading')
const heading = useTemplateRef('heading')
const startedAt = ref<number | null>(null)
const elapsedSeconds = ref<number | null>(null)
const timedOut = ref(false)
const finished = computed(() => elapsedSeconds.value !== null)
let paused = false
let pausedElapsedMs: number | null = null

const clock = usePlayTimer({
  timer: computed(() => props.initial.timer),
  startedAt,
  elapsedSeconds,
  timedOut,
  isFinished: finished,
  expire: () => finish(true),
})

provide(PLAY_TIMER_KEY, clock)
usePlayerScrollRelease(() => finished.value || imageState.value !== 'ready')
useSeoMeta({ title: () => props.initial.title, robots: 'noindex, nofollow' })

function start() {
  if (paused) pausedElapsedMs = 0
  else startedAt.value = Date.now()
}

usePlayerPause(
  () => {
    paused = true
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    startedAt.value = null
  },
  () => {
    paused = false
    if (pausedElapsedMs === null) return
    startedAt.value = Date.now() - pausedElapsedMs
    pausedElapsedMs = null
  },
)

async function finish(isExpired = false) {
  if (startedAt.value === null) return
  const { timer } = props.initial
  const elapsed = Math.max(0, Math.floor((Date.now() - startedAt.value) / MS_PER_SECOND))
  timedOut.value = isExpired
  elapsedSeconds.value = timer.mode === 'limit' ? Math.min(elapsed, timer.seconds) : elapsed
  startedAt.value = null
  await nextTick()
  focusInPlace(heading.value)
}

function restart() {
  timedOut.value = false
  elapsedSeconds.value = null
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.puzzle-play {
  container: puzzle-play / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: safe center;
  min-height: 100%;
  padding: 4px;
  color: var(--g-text);
  text-align: center;
}

.puzzle-play__card.entrance-card--framed {
  margin-top: 8px;
  padding: 8px 8px 12px;

  @include tablet {
    padding: 12px 12px 14px;
  }
}

.puzzle-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.puzzle-play__problem,
.puzzle-play__result {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 16px;
  font-weight: 600;

  p {
    margin: 0;
  }
}

.puzzle-play__retry {
  @include play-secondary;
}

.puzzle-play__heading {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.puzzle-play__picture {
  width: min(100%, max(180px, var(--player-slot-height, 100dvh) - 300px));
  aspect-ratio: 1;
  border-radius: var(--radius-s);
  box-shadow: 0 6px 24px rgb(var(--rgb-night) / 0.2);
  object-fit: cover;
}

.puzzle-play__again {
  @include play-action;

  width: auto;
}
</style>
