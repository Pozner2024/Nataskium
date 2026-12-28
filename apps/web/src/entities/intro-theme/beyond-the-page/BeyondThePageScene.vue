<template>
  <div
    ref="root"
    class="beyond-the-page-scene"
    :class="{ 'beyond-the-page-scene--finished': ended }"
    aria-hidden="true"
  >
    <video
      v-if="starting && !ended"
      ref="film"
      class="beyond-the-page-scene__film"
      muted
      playsinline
      preload="none"
      @playing="onPlaying"
      @ended="finish"
      @error="finish"
    />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'
import filmUrl from './intro.mp4?no-inline'
import smallFilmUrl from './intro-small.mp4?no-inline'
import portraitFilmUrl from './intro-portrait.mp4?no-inline'

const LOAD_TIMEOUT_MS = 2500
const PLAYBACK_TIMEOUT_MS = 8500
const SMALL_FRAME_WIDTH = 640

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const film = useTemplateRef<HTMLVideoElement>('film')
const upcomingFilm = ref<string>()
const starting = ref(false)
const ended = ref(false)
let played = false
let timeout = 0
let settle: (() => void) | undefined

function finish() {
  if (ended.value) return
  ended.value = true
  clearTimeout(timeout)
  const element = film.value
  if (element) {
    element.pause()
    element.removeAttribute('src')
    element.load()
  }
  if (played) sound?.stop()
  settle?.()
  settle = undefined
  emit('clean')
}

function filmFor({ clientWidth, clientHeight }: HTMLElement) {
  if (clientHeight >= clientWidth) return portraitFilmUrl
  return clientWidth <= SMALL_FRAME_WIDTH ? smallFilmUrl : filmUrl
}

function onPlaying() {
  if (played || ended.value) return
  played = true
  clearTimeout(timeout)
  timeout = window.setTimeout(finish, PLAYBACK_TIMEOUT_MS)
  sound?.playIntro?.()
}

async function begin() {
  await nextTick()
  const element = film.value
  if (!element || ended.value || document.hidden) return finish()
  element.muted = true
  element.src = filmFor(element)
  try {
    await element.play()
  } catch {
    finish()
  }
}

function play() {
  if (ended.value || starting.value) return
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
  return new Promise<void>((resolve) => {
    settle = resolve
    starting.value = true
    timeout = window.setTimeout(finish, LOAD_TIMEOUT_MS)
    void begin()
  })
}

function skipIfHidden() {
  if (starting.value && document.hidden) finish()
}

watch(() => active, (ready) => {
  if (ready && !starting.value) finish()
}, { immediate: true })
useHead(() => ({ link: upcomingFilm.value ? [{ rel: 'prefetch', as: 'video', href: upcomingFilm.value }] : [] }))
onMounted(() => {
  document.addEventListener('visibilitychange', skipIfHidden)
  if (root.value && !ended.value && !matchMedia('(prefers-reduced-motion: reduce)').matches) upcomingFilm.value = filmFor(root.value)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  finish()
})
defineExpose({ play, skip: finish })
</script>

<style scoped lang="scss">
.beyond-the-page-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #000;
  container-type: size;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: url('./start.webp') center / contain no-repeat;

    @container (orientation: portrait) {
      background-image: url('./start-portrait.webp');
    }
  }

  &--finished::before {
    background-image: url('./letters.webp');

    @container (orientation: portrait) {
      background-image: url('./letters-portrait.webp');
    }
  }

  &__film {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
}
</style>
