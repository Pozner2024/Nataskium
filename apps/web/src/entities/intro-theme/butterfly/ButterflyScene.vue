<template>
  <div ref="root" class="butterfly-scene" aria-hidden="true">
    <div class="butterfly-scene__page" />
    <canvas v-if="isAnimated && phase !== 'still'" ref="canvas" class="butterfly-scene__canvas" @webglcontextlost="onContextLost" />
    <canvas v-if="isAnimated && (phase === 'cover' || phase === 'playing')" ref="pencil" class="butterfly-scene__pencil" />
    <div v-if="phase === 'cover' || phase === 'playing'" class="butterfly-scene__cover" :class="{ 'butterfly-scene__cover--away': phase === 'playing' }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { createConductor } from '../stage/conductor'
import { hasGraphics, isLightDevice } from '../stage/device'
import { isWeakView } from '../stage/weakGraphics'
import type { IntroSound } from '../types'
import type { Film } from './film'
import { motion } from './motion'
import type { Reactions } from './reactions'

const { sound, active, finished = false } = defineProps<{ sound: IntroSound | null; active: boolean; finished?: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const pencil = useTemplateRef<HTMLCanvasElement>('pencil')

// live — холст остался фоном игры, still — вместо него снимок последнего кадра
const phase = ref<'cover' | 'playing' | 'live' | 'still'>('cover')
const isAnimated = ref(false)
// Сцена не готова — ждём не дольше, затем задание начинается без интро
const LOAD_MS = 6000
const END_TOLERANCE_MS = 100
// Карточка успевает появиться к последнему кадру
const HANDOFF_SECONDS = motion.duration - 0.75

type Stage = {
  film: Film
  conductor: ReturnType<typeof createConductor>
  reactions: Reactions
}

const preparation = new AbortController()
let loading: Promise<Stage> | undefined
let stage: Stage | undefined
let observer: ResizeObserver | undefined
let settle: (() => void) | undefined
let isStarting = false
let isConcluded = false
let isLaunchSounding = false
let timeout = 0

function isReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

function cardBox(): DOMRect | null {
  return root.value?.closest('.intro-player')?.querySelector('.entrance-card')?.getBoundingClientRect() ?? null
}

async function loadStage(): Promise<Stage> {
  const { signal } = preparation
  const [{ createFilm }, { createConductor }, { createReactions }, room, art] = await Promise.all([
    import('./film'),
    import('../stage/conductor'),
    import('./reactions'),
    import('./room').then(({ prepareRoom }) => prepareRoom(signal)),
    import('./art').then(({ loadArt }) => loadArt(isLightDevice() ? 'small' : 'full', signal)),
    nextTick(),
  ])
  signal.throwIfAborted()
  const film = canvas.value && pencil.value && createFilm(canvas.value, pencil.value, room, art)
  if (!film) throw new Error('Сцена бабочки не создана')
  const { sprites } = art
  try {
    stage = { film, conductor: createConductor(film, film.view, motion.playbackFlight, isWeakView(film.view)), reactions: createReactions(film, sprites, cardBox) }
  } catch (error) {
    film.dispose()
    throw error
  }
  return stage
}

function prepare() {
  isAnimated.value = true
  loading = loadStage()
  // Ошибку увидит begin; до старта ждать некому
  loading.catch(() => {})
}

function release() {
  preparation.abort()
  clearTimeout(timeout)
  observer?.disconnect()
  stage?.reactions.dispose()
  stage?.conductor.stop()
  stage?.film.dispose()
  loading = stage = observer = undefined
}

function handoff() {
  settle?.()
  settle = undefined
}

function conclude() {
  if (isConcluded) return
  isConcluded = true
  clearTimeout(timeout)
  if (canvas.value) delete canvas.value.dataset.butterflyEnd
  handoff()
  emit('clean')
}

function showSnapshot() {
  if (phase.value === 'still') return
  if (phase.value === 'playing') sound?.stop()
  phase.value = 'still'
  release()
  conclude()
}

function showLivePage({ conductor, reactions }: Stage) {
  conductor.stop()
  try {
    reactions.land()
  } catch {
    return showSnapshot()
  }
  if (phase.value === 'playing') sound?.stop()
  phase.value = 'live'
  observeSize()
  conclude()
}

function finish() {
  if (phase.value === 'live' || phase.value === 'still') return
  if (stage) showLivePage(stage)
  else showSnapshot()
}

function launch() {
  if (!stage || phase.value !== 'live') return
  stage.reactions.finish()
  // В скрытой вкладке и без движения взлёта не видно — звучать нечему
  if (document.hidden || isReducedMotion()) return
  isLaunchSounding = true
  sound?.play('butterflyLaunch')
}

function returnToPage() {
  if (isLaunchSounding) sound?.stop()
  isLaunchSounding = false
  stage?.reactions.reset()
}

function observeSize() {
  if (observer || !canvas.value || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => (phase.value === 'live' ? stage?.reactions : stage?.conductor)?.resize())
  observer.observe(canvas.value)
}

function run({ film, conductor, reactions }: Stage) {
  reactions.prepare()
  conductor.draw(0)
  observeSize()
  phase.value = 'playing'
  sound?.playIntro?.()
  clearTimeout(timeout)
  timeout = window.setTimeout(finish, motion.duration * 1000 + END_TOLERANCE_MS)
  const started = conductor.run(motion.duration, (seconds) => {
    if (seconds >= HANDOFF_SECONDS) handoff()
  }, finish, showSnapshot)
  film.view.dataset.butterflyEnd = String(started + motion.duration * 1000)
}

async function begin() {
  try {
    const ready = await loading
    if (phase.value !== 'cover') return
    if (!ready || document.hidden) return finish()
    run(ready)
  } catch {
    showSnapshot()
  }
}

function play() {
  if (isStarting || phase.value !== 'cover') return
  if (!isAnimated.value || isReducedMotion()) return showSnapshot()
  if (document.hidden) return finish()
  return new Promise<void>((resolve) => {
    settle = resolve
    isStarting = true
    timeout = window.setTimeout(showSnapshot, LOAD_MS)
    void begin()
  })
}

// Видеокарта пропала, пока открыт стартовый экран: обложка остаётся, а «Начать» откроет задание без интро
function onContextLost() {
  if (phase.value !== 'cover' || isStarting) return showSnapshot()
  release()
  isAnimated.value = false
}

function skipIfHidden() {
  if (document.hidden && (isStarting || phase.value === 'playing')) finish()
}

// active меняется и при открытии правил, поэтому важен только до старта
watch(() => active, (ready) => {
  if (ready && phase.value === 'cover' && !isStarting) finish()
}, { immediate: true })
watch(() => finished, (done) => {
  if (done) launch()
  else returnToPage()
})
onMounted(() => {
  document.addEventListener('visibilitychange', skipIfHidden)
  if (phase.value === 'cover' && !isReducedMotion() && hasGraphics()) prepare()
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  showSnapshot()
})
defineExpose({ play, skip: finish, answer: () => stage?.reactions.answer() })
</script>

<style scoped lang="scss">
.butterfly-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #f9eedb;

  &__page,
  &__canvas,
  &__pencil,
  &__cover {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Последний кадр интро и фон игры — один снимок: книга не прыгает
  &__page {
    background: url('./art/page-wide.webp') center / cover no-repeat;

    @container (max-aspect-ratio: 1) {
      background-image: url('./art/page-tall.webp');
    }
  }

  &__cover {
    background: #f9eedb url('./art/poster-wide.webp') center / cover no-repeat;
    transition: opacity 0.35s ease;

    @container (max-aspect-ratio: 1) {
      background-image: url('./art/poster-tall.webp');
    }

    &--away {
      opacity: 0;
    }
  }
}
</style>
