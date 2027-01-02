<template>
  <div
    ref="rootRef"
    class="intro-player"
    :class="{
      'intro-player--light': isLight,
      'intro-player--stereometry': introTheme === 'stereometry',
      'intro-player--stereometry-start': introTheme === 'stereometry' && phase === 'start',
      'intro-player--stereometry-result': introTheme === 'stereometry' && finished,
      'intro-player--mechanics': introTheme === 'mechanics',
      'intro-player--probability': probability,
      'intro-player--probability-start': probability && phase === 'start',
      'intro-player--nature-of-light': introTheme === 'nature-of-light',
      'intro-player--beyond-the-page': introTheme === 'beyond-the-page',
      'intro-player--butterfly': introTheme === 'butterfly',
      'intro-player--sunny-desk': introTheme === 'sunny-desk',
      'intro-player--blossom': introTheme === 'blossom',
      'intro-player--blossom-result': introTheme === 'blossom' && finished,
      'intro-player--knowledge-engine': introTheme === 'knowledge-engine',
      'intro-player--chalkboard': introTheme === 'chalkboard',
      'intro-player--scrollable': isScrollable,
      'intro-player--cube': introTheme === 'cube',
      'intro-player--sands-of-time': introTheme === 'sands-of-time',
      'intro-player--crystallization': introTheme === 'crystallization',
      'intro-player--matrix': introTheme === 'matrix',
      'intro-player--universe': introTheme === 'universe',
      'intro-player--universe-result': introTheme === 'universe' && finished,
      'intro-player--matrix-result': introTheme === 'matrix' && finished,
      'intro-player--done': phase === 'done',
      'intro-player--result': finished,
      'intro-player--timer': timerCount > 0,
    }"
    :style="actionColors"
  >
    <div v-if="!introTheme" class="intro-player__pcb" />
    <!-- Сцена темы кодом лежит там же, где статичная плата и ролик: позади скрима и содержимого -->
    <IntroTheme
      v-if="introTheme"
      ref="themeSceneRef"
      :theme-key="introTheme"
      :sound="themeSound"
      :active="phase === 'done' && !rulesOpen"
      :finished="finished"
      :total-stops="totalStops"
      @clean="onSceneClean"
    />
    <video
      v-if="src && !introTheme"
      ref="videoRef"
      class="intro-player__video"
      :class="{ 'intro-player__video--hidden': phase === 'start' }"
      :src="src"
      :poster="poster"
      playsinline
      preload="auto"
      aria-hidden="true"
      @ended="finish"
      @error="onVideoError"
      @volumechange="syncMuted"
    />
    <SandGust v-if="introTheme === 'sands-of-time' && phase === 'done'" ref="sandGust" />
    <BlossomPetals v-if="introTheme === 'blossom' && phase === 'done'" ref="blossomPetals" />
    <div
      v-if="phase === 'done'"
      class="intro-player__scrim"
      :class="{ 'intro-player__scrim--hidden': introTheme === 'stereometry' && !entranceSettled }"
    />
    <div v-if="(probability || introTheme === 'stereometry') && phase === 'start'" class="intro-player__cover-backdrop" :style="coverBackdropStyle" />
    <StereometryCoverFigures v-if="introTheme === 'stereometry' && phase === 'start'" :paused="rulesOpen" />
    <!-- Живой фон — на стартовом экране и в игре; во время заставки его нет -->
    <IntroThemeAmbience v-if="introTheme && phase !== 'playing'" :theme-key="introTheme" />

    <div v-if="$slots.toolbar" class="intro-player__toolbar">
      <slot name="toolbar" />
    </div>

    <!-- Иконки: Lucide, лицензия ISC, https://lucide.dev -->
    <div v-if="phase !== 'done'" class="intro-player__top" :class="{ 'intro-player__top--revealing': phase === 'revealing', 'intro-player__top--cover': phase === 'start' && canFullscreen, 'intro-player__top--no-controls': phase === 'start' && !canFullscreen }">
      <button
        v-if="phase !== 'start' || skippable"
        type="button"
        class="intro-player__skip"
        :class="{ 'intro-player__skip--scrim': hasStartScrim && !probability && introTheme !== 'stereometry' }"
        @click="skip"
      >
        {{ skipLabel }}
        <svg class="intro-player__skip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <polygon points="5 4 15 12 5 20 5 4" />
          <line x1="19" x2="19" y1="5" y2="19" />
        </svg>
      </button>
    </div>

    <div v-if="phase === 'start'" class="intro-player__start">
      <CoverCard
        :intro-theme="introTheme"
        :type-label="typeLabel"
        :title="title"
        :hint="hint"
        :start-label="startLabel"
        :rules-label="rulesLabel"
        :has-rules="rules.length > 0"
        @start="start"
        @rules="rulesOpen = true"
      />
    </div>

    <!-- Таймер игры: на телефоне в левом верхнем углу, на широком экране — в колонке слева. Отдельной полосы нет -->
    <div v-show="phase === 'done' && intro" ref="timerRef" class="intro-player__timer" />

    <Transition name="intro-player-fade">
      <div v-if="phase === 'done' || phase === 'revealing'" class="intro-player__body" :inert="phase === 'revealing'">
        <!-- Слот листается сам: фон и полосы стоят на месте -->
        <div
          ref="scrollRef"
          class="intro-player__content"
          :class="{ 'intro-player__content--released': scrollReleased }"
          role="region"
          :aria-label="title"
          tabindex="0"
          @click.capture="onAnswerClick"
          @scroll="measureSlot"
        >
          <slot :play-sound="playGameSound" />
        </div>
        <!-- Телефон: сплошная полоса сверху под таймером и кнопками, игра листается под ней -->
        <div class="intro-player__bar" />
        <div v-if="hasMore" class="intro-player__more">
          <button type="button" class="intro-player__more-button" :aria-label="scrollDownLabel" @click="scrollToEnd" />
        </div>
      </div>
    </Transition>

    <!-- Поверх задания: порыв уносит последний вопрос и открывает результат -->
    <BlossomGust v-if="introTheme === 'blossom' && finished" />

    <div class="intro-player__controls" :class="{ 'intro-player__controls--bar': phase === 'done', 'intro-player__controls--cover': phase === 'start' }">
      <button
        v-if="phase === 'done' && rules.length > 0"
        type="button"
        class="intro-player__control"
        :aria-label="rulesLabel"
        @click="rulesOpen = true"
      >
        <svg class="intro-player__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <path d="M12 17h.01" />
        </svg>
      </button>
      <button
        v-if="phase === 'playing' || phase === 'revealing' || (phase === 'done' && themeSound && soundUnlocked)"
        type="button"
        class="intro-player__control"
        :class="{ 'intro-player__control--scrim': hasStartScrim }"
        :aria-label="isMuted ? unmuteLabel : muteLabel"
        @click="toggleMuted"
      >
        <svg class="intro-player__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"
          />
          <template v-if="isMuted">
            <line x1="22" x2="16" y1="9" y2="15" />
            <line x1="16" x2="22" y1="9" y2="15" />
          </template>
          <template v-else>
            <path d="M16 9a5 5 0 0 1 0 6" />
            <path d="M19.364 18.364a9 9 0 0 0 0-12.728" />
          </template>
        </svg>
      </button>
      <button
        v-if="canFullscreen"
        type="button"
        class="intro-player__control"
        :class="{ 'intro-player__control--scrim': hasStartScrim }"
        :aria-label="isFullscreen ? exitFullscreenLabel : enterFullscreenLabel"
        @click="toggleFullscreen"
      >
        <svg class="intro-player__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <template v-if="isFullscreen">
            <path d="M8 3v3a2 2 0 0 1-2 2H3" />
            <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
            <path d="M3 16h3a2 2 0 0 1 2 2v3" />
            <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
          </template>
          <template v-else>
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </template>
        </svg>
      </button>
    </div>

    <!-- Внутри корня: в полноэкранном режиме окно видно поверх игры. Пока оно открыто в игре, таймер на паузе -->
    <AppDialog v-if="rules.length > 0" v-model:open="rulesOpen" :title="rulesLabel">
      <div class="intro-player__rules-sheet">
        <ol class="intro-player__rules">
          <li v-for="(step, index) in rules" :key="index">{{ step }}</li>
        </ol>
        <p v-if="rulesNote" class="intro-player__rules-note">{{ rulesNote }}</p>
      </div>
      <template #actions>
        <button class="intro-player__rules-close" type="button" autofocus @click="rulesOpen = false">{{ rulesCloseLabel }}</button>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import CoverCard from './CoverCard.vue'
import StereometryCoverFigures from './StereometryCoverFigures.vue'
import SandGust from './SandGust.vue'
import { useAnswerReaction } from './useAnswerReaction'
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { AppDialog } from '@/shared'
import { PLAYER_ENTRANCE_KEY, PLAYER_MOVE_KEY, PLAYER_PAUSE_KEY, PLAYER_RESULT_KEY, PLAYER_SCROLL_KEY, PLAYER_SCROLL_RELEASE_KEY, PLAYER_SOUND_KEY, PLAYER_TIMER_SLOT_KEY } from '@/features/play-session'
import { BlossomGust, BlossomPetals, IntroTheme, IntroThemeAmbience, createIntroEntrance, createIntroSound, createQuestionSwap, findCoverPalette, findTheme, isNataskiumTheme, isProbabilityTheme, stereometryPosterPortraitUrl, stereometryPosterUrl, type GameSoundName, type IntroSound, type QuestionSwap } from '@/entities/intro-theme'

const props = withDefaults(
  defineProps<{
    // Ролика нет — «Начать» ведёт сразу к содержимому
    src?: string | null
    poster?: string
    // false — без интро и без полосы: содержимое сразу (ошибки загрузки, «не найдено»)
    intro?: boolean
    // «Пропустить» уже на стартовом экране (предпросмотр учителя)
    skippable?: boolean
    theme?: 'night' | 'light'
    // Тема кодом (ADR 0015): интро рисует сцена темы, ролик не нужен. Тон темы перекрывает theme
    introTheme?: string | null
    totalStops?: number
    typeLabel: string
    title: string
    hint: string
    startLabel: string
    skipLabel: string
    enterFullscreenLabel: string
    exitFullscreenLabel: string
    unmuteLabel: string
    muteLabel: string
    scrollDownLabel: string
    // «Как играть»: шаги правил игры; пусто — кнопки и окна нет
    rules?: string[]
    rulesNote?: string
    rulesLabel?: string
    rulesCloseLabel?: string
  }>(),
  {
    src: null,
    poster: undefined,
    intro: true,
    skippable: false,
    theme: 'night',
    introTheme: null,
    totalStops: 1,
    rules: () => [],
    rulesNote: '',
    rulesLabel: '',
    rulesCloseLabel: '',
  },
)

const emit = defineEmits<{ done: [] }>()

// Выбор живёт на странице: при смене формата проигрыватель создаётся заново, а звук остаётся как был
const isMuted = defineModel<boolean>('muted', { default: false })

type Phase = 'start' | 'playing' | 'revealing' | 'done'

// Запас, после которого считается, что слот долистан до конца
const SCROLL_END_TOLERANCE_PX = 1

const videoRef = ref<HTMLVideoElement | null>(null)
const themeSceneRef = ref<InstanceType<typeof IntroTheme> | null>(null)
// Звуки темы кодом: включаются в обработчике «Начать» (жест пользователя), при пропуске и reduced motion молчат
const themeSound = shallowRef<IntroSound | null>(props.introTheme ? createIntroSound(props.introTheme) : null)
if (isMuted.value) themeSound.value?.setMuted(true)
const soundUnlocked = ref(false)
const probability = computed(() => isProbabilityTheme(props.introTheme))
const coverBackdropStyle = computed(() => (
  props.introTheme === 'stereometry'
    ? {
        '--stereometry-poster': `url('${stereometryPosterUrl}')`,
        '--stereometry-poster-portrait': `url('${stereometryPosterPortraitUrl}')`,
      }
    : undefined
))
// Кнопки действий в задании и «Пройти ещё раз» — того же цвета, что «Начать» на обложке (ADR 0033)
const actionColors = computed(() => {
  const { button, buttonText } = findCoverPalette(props.introTheme)
  return { '--g-action': button, '--g-action-text': buttonText }
})
const isLight = computed(() => (
  props.introTheme ? findTheme(props.introTheme).tone === 'light' : props.theme === 'light'
))
// Без темы кадр за «Пропустить» и кнопками заранее не известен (ролик), поэтому подложка для контраста есть всегда
const hasStartScrim = computed(() => (props.introTheme ? findTheme(props.introTheme).startScrim : true))
const rootRef = ref<HTMLElement | null>(null)
const sandGust = ref<InstanceType<typeof SandGust> | null>(null)
const blossomPetals = ref<InstanceType<typeof BlossomPetals> | null>(null)
const scrollRef = ref<HTMLElement | null>(null)
const timerRef = ref<HTMLElement | null>(null)
const phase = ref<Phase>(props.intro ? 'start' : 'done')
const waitsForLastFrame = computed(() => props.introTheme === 'knowledge-engine' || props.introTheme === 'chalkboard')
const canFullscreen = ref(false)
const isFullscreen = ref(false)
const hasMore = ref(false)
const isScrollable = ref(false)
const timerCount = ref(0)
// Ролик играть нельзя (нет ролика, reduced-motion или ошибка загрузки): «Начать» ведёт сразу к содержимому
const isVideoUnavailable = ref(!props.src)
let resizeObserver: ResizeObserver | null = null

const scrollReleased = ref(false)
const finished = ref(false)
// В «Стереометрии» туман появляется плавно уже после прилёта первого задания
const entranceSettled = ref(!props.intro || props.introTheme !== 'stereometry')

// undefined — первый вопрос ещё не запросил вылет, null — вылет уже использован или его нет.
let firstEntrance: ReturnType<typeof createIntroEntrance> | undefined
let unmounted = false
// При смене тона внутри одной темы сохраняем разблокированный звук.
let questionSwap: { key: string | null; reduced: boolean; swap: QuestionSwap | null } | null = null

function soundFamily(key: string | null | undefined) {
  if (!key) return null
  if (isNataskiumTheme(key)) return 'nataskium'
  return isProbabilityTheme(key) ? 'probability' : key
}

function preloadSound(sound: IntroSound | null) {
  if (!isReducedMotion() && !isNataskiumTheme(props.introTheme)) sound?.preload?.()
}

watch(
  () => props.introTheme,
  (next, prev) => {
    if (next === prev) return
    if (firstEntrance) {
      firstEntrance.cancel()
      firstEntrance = null
    }
    questionSwap?.swap?.cancel()
    questionSwap = null
    if (soundFamily(next) === soundFamily(prev)) return
    themeSound.value?.dispose()
    const created = next ? createIntroSound(next) : null
    if (created) {
      created.setMuted(isMuted.value)
      preloadSound(created)
      if (soundUnlocked.value && !isReducedMotion()) created.unlock()
    }
    themeSound.value = created
  },
)

provide(PLAYER_ENTRANCE_KEY, {
  get framed() {
    return !!props.introTheme && isNataskiumTheme(props.introTheme)
  },
  take: () => {
    if (firstEntrance !== undefined || !props.introTheme || !rootRef.value) return null
    const entrance = createIntroEntrance(props.introTheme, rootRef.value, isReducedMotion(), themeSound.value)
    if (!entrance) {
      firstEntrance = null
      entranceSettled.value = true
      return null
    }
    if (props.introTheme !== 'stereometry') {
      firstEntrance = entrance
      return firstEntrance
    }
    firstEntrance = {
      run: async (target) => {
        try {
          await entrance.run(target)
        } finally {
          entranceSettled.value = true
        }
      },
      cancel: () => {
        entrance.cancel()
        entranceSettled.value = true
      },
    }
    return firstEntrance
  },
  swap: () => {
    const reduced = isReducedMotion()
    if (questionSwap?.key !== props.introTheme || questionSwap.reduced !== reduced) {
      questionSwap?.swap?.cancel()
      const stage = rootRef.value
      const camera = stage && ['stereometry', 'mechanics', 'nature-of-light'].includes(props.introTheme ?? '')
        ? { stage, advance: (index?: number) => themeSceneRef.value?.advance(index) }
        : undefined
      questionSwap = {
        key: props.introTheme,
        reduced,
        swap: createQuestionSwap(props.introTheme, reduced, themeSound.value, camera),
      }
    }
    return questionSwap.swap
  },
})

const rulesOpen = ref(false)
provide(PLAYER_PAUSE_KEY, computed(() => phase.value === 'revealing' || (rulesOpen.value && phase.value === 'done')))
provide(PLAYER_RESULT_KEY, finished)

watch(
  () => props.introTheme,
  (theme) => {
    if (phase.value !== 'done') entranceSettled.value = !props.intro || theme !== 'stereometry'
  },
)

watch(finished, (done) => {
  if (done) entranceSettled.value = true
})
function reactToAnswer(): void {
  if (isReducedMotion()) return
  if (props.introTheme === 'butterfly' || props.introTheme === 'knowledge-engine' || props.introTheme === 'chalkboard' || props.introTheme === 'universe') themeSceneRef.value?.answer()
  blossomPetals.value?.drop()
}
const answerReaction = useAnswerReaction(reactToAnswer)

function playGameSound(name: GameSoundName): void {
  themeSound.value?.play(name)
  answerReaction.onSound(name)
}
provide(PLAYER_SOUND_KEY, playGameSound)
provide(PLAYER_MOVE_KEY, reactToAnswer)

provide(PLAYER_SCROLL_KEY, scrollRef)
provide(PLAYER_SCROLL_RELEASE_KEY, scrollReleased)
provide(PLAYER_TIMER_SLOT_KEY, {
  target: computed(() => (props.intro ? timerRef.value : null)),
  attach: () => {
    timerCount.value += 1
    return () => {
      timerCount.value -= 1
    }
  },
})

function finish() {
  if (phase.value === 'done') return
  if (phase.value === 'revealing') firstEntrance?.cancel()
  phase.value = 'done'
  emit('done')
}

function onSceneClean() {
  if (unmounted || !waitsForLastFrame.value) return
  if (phase.value === 'playing' || phase.value === 'revealing') finish()
}

function onVideoError() {
  isVideoUnavailable.value = true
  if (phase.value === 'playing') finish()
}

function onAnswerClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  answerReaction.onClick(event.target)
  if (!sandGust.value) return
  if (event.target.closest('button[aria-pressed]:not(:disabled):not([data-view-control])') && !isReducedMotion()) sandGust.value.play()
}

function isReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

// Раскладка интро считается один раз: два кадра, чтобы размер после смены экрана устоялся
async function playThemeIntro() {
  phase.value = 'playing'
  await nextFrame()
  await nextFrame()
  if (unmounted || phase.value !== 'playing') return
  const playingTheme = props.introTheme
  await themeSceneRef.value?.play()
  if (unmounted) return
  // Пока проявляется задание, доступны только кнопки интро. Таймер ждёт события clean.
  if (waitsForLastFrame.value && playingTheme === props.introTheme && phase.value === 'playing') {
    phase.value = 'revealing'
    return
  }
  finish()
}

async function requestFullscreenQuietly() {
  try {
    await rootRef.value?.requestFullscreen()
  } catch {
    // Браузер вправе отказать: остаёмся как есть
  }
}

async function playWithSoundOrMuted(video: HTMLVideoElement) {
  video.muted = false
  try {
    await video.play()
    return
  } catch {
    // «Пропустить» прерывает запуск: ролик уже не нужен
    if (phase.value !== 'playing') return
    video.muted = true
  }
  try {
    await video.play()
  } catch {
    finish()
  }
}

function start() {
  if (props.introTheme) {
    if (!isReducedMotion()) {
      soundUnlocked.value = true
      themeSound.value?.unlock()
      void playThemeIntro()
      return
    }
    finish()
    return
  }
  // Полный экран — только по кнопке «На весь экран», «Начать» его не включает (решение пользователя 2026-11-21)
  const video = videoRef.value
  if (!video || isVideoUnavailable.value) {
    finish()
    return
  }
  phase.value = 'playing'
  void playWithSoundOrMuted(video)
}

function skip() {
  if (props.introTheme) {
    // «Пропустить» на стартовом экране — тоже жест: звуки игры включаются, звук интро обрывается
    if (!isReducedMotion()) {
      soundUnlocked.value = true
      themeSound.value?.unlock()
    }
    themeSound.value?.stop()
    themeSceneRef.value?.skip()
    finish()
    return
  }
  const video = videoRef.value
  video?.pause()
  // Последний кадр остаётся фоном под содержимым
  if (video && Number.isFinite(video.duration)) video.currentTime = video.duration
  finish()
}

function syncMuted() {
  if (videoRef.value) isMuted.value = videoRef.value.muted
}

function toggleMuted() {
  if (themeSound.value) {
    // Значение хранит страница: сразу после записи isMuted ещё старый
    const muted = !isMuted.value
    isMuted.value = muted
    themeSound.value.setMuted(muted)
    return
  }
  if (videoRef.value) videoRef.value.muted = !videoRef.value.muted
}

function syncFullscreen() {
  isFullscreen.value = document.fullscreenElement === rootRef.value
}

async function toggleFullscreen() {
  if (!document.fullscreenElement) {
    await requestFullscreenQuietly()
    return
  }
  try {
    await document.exitFullscreen()
  } catch {
    // Выход мог уже произойти по Esc
  }
}

// Высота слота нужна игре для колонки, которая листается сама (слова сопоставления на широком экране)
function measureSlot() {
  const element = scrollRef.value
  isScrollable.value = element !== null && element.scrollHeight > element.clientHeight + SCROLL_END_TOLERANCE_PX
  hasMore.value = element !== null && element.scrollTop + element.clientHeight < element.scrollHeight - SCROLL_END_TOLERANCE_PX
  element?.style.setProperty('--player-slot-height', `${element.clientHeight}px`)
}

// Кнопка исчезает в конце прокрутки: фокус переходит на слот, а не теряется
function scrollToEnd() {
  const element = scrollRef.value
  if (!element) return
  const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element.focus({ preventScroll: true })
  element.scrollTo({ top: element.scrollHeight, behavior: isReducedMotion ? 'auto' : 'smooth' })
}

// Высота содержимого меняется без прокрутки (новый вопрос, итог): тень «ниже ещё есть» пересчитывается
function observeContent(element: HTMLElement | null) {
  resizeObserver?.disconnect()
  resizeObserver = null
  if (!element || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(measureSlot)
  resizeObserver.observe(element)
  for (const child of element.children) resizeObserver.observe(child)
  measureSlot()
}

watch(scrollRef, async (element) => {
  await nextTick()
  observeContent(element)
})

// Ввод букв и перетаскивание могут происходить без звука выбора.
watch(
  () => props.introTheme === 'stereometry' ? scrollRef.value : null,
  (slot, _, onCleanup) => {
    if (!slot) return
    const interact = () => themeSceneRef.value?.interact()
    slot.addEventListener('pointerdown', interact, true)
    slot.addEventListener('keydown', interact, true)
    onCleanup(() => {
      slot.removeEventListener('pointerdown', interact, true)
      slot.removeEventListener('keydown', interact, true)
    })
  },
)

onMounted(() => {
  canFullscreen.value = document.fullscreenEnabled
  preloadSound(themeSound.value)
  document.addEventListener('fullscreenchange', syncFullscreen)
  // Ошибка могла случиться до гидрации, пока слушателей ещё не было
  if (videoRef.value?.error || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    isVideoUnavailable.value = true
  }
})

onBeforeUnmount(() => {
  unmounted = true
  firstEntrance?.cancel()
  questionSwap?.swap?.cancel()
  themeSound.value?.dispose()
  document.removeEventListener('fullscreenchange', syncFullscreen)
  resizeObserver?.disconnect()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

$edge: rgb(0 0 0 / 0.5);
// Поля страницы над и под окном проигрывателя на планшете и десктопе
$window-margin: 48px;
// Поля окна слева и справа на десктопе
$window-side-desktop: 40px;
$rail-gap: 12px;
// Отступ от углов окна и размер угловых кнопок
$game-corner-gap: 12px;
$game-corner-size: 56px;
// Кнопки звука и экрана: отступы от углов и место под ними в слоте игры
$controls-edge: 20px;
$controls-bottom: 28px;
$controls-clearance: $controls-bottom + $game-corner-size + $game-corner-gap;
// Телефон в игре: кнопки в верхней полосе, снизу место только под стрелку «листайте ниже»
$slot-bottom-phone: 36px;
// Кнопки в полосе на телефоне: меньше угловых, по центру полосы высотой с таймер
$control-size-bar: 44px;
$control-gap-bar: 10px;
$control-icon-bar: 22px;
// Высота полосы на телефоне: кнопка и по 8px сверху и снизу. Таймер на телефоне — только цифры, помещается
$bar-pad: 8px;
$bar-height: $control-size-bar + $bar-pad * 2;
// Кнопки в углу на планшете и шире: «Как играть», звук, полный экран
$controls-gap: 14px;
$control-size-wide: 48px;
$controls-count: 3;
$controls-width-wide: $controls-count * $control-size-wide + ($controls-count - 1) * $controls-gap;
// Центр кнопок вровень с кнопкой нижней полосы игры («Проверить»: 14px отступ + 56px кнопка): 18 + 48 / 2 = 14 + 56 / 2
$controls-bottom-wide: 18px;
// Телефон на боку: кнопки столбиком справа, под них оставлена колонка
$controls-column: $control-size-wide + $game-corner-gap * 2;
// Обложка на вертикальном телефоне: «На весь экран» в верхнем ряду, слева от «Пропустить»
$cover-top: 16px;

@mixin pressable($shadow-size, $pressed-size) {
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease,
    background-color 0.15s ease;

  &:active {
    transform: translateY(#{$shadow-size - $pressed-size}) ;
  }

  &:focus-visible {
    outline: 4px solid var(--g-focus);
    outline-offset: 3px;
  }
}

// transform, filter, contain и backdrop-filter на корне и слоте запрещены: с ними position: fixed
// летящей плитки считается не от окна. Всё, что поверх игры, живёт внутри корня (иначе не видно в полном экране)
.intro-player {
  // Тема по умолчанию — ночной кадр. Под другой кадр ролика меняется только набор переменных
  --g-text: var(--color-white);
  --g-muted: rgb(var(--rgb-white) / 0.88);
  --g-surface: rgb(var(--rgb-white) / 0.12);
  --g-surface-hover: rgb(var(--rgb-white) / 0.2);
  --g-chip: rgb(var(--rgb-white) / 0.16);
  --g-line: rgb(var(--rgb-white) / 0.5);
  --g-divider: rgb(var(--rgb-white) / 0.2);
  --g-sticky: var(--color-night);
  --g-accent: var(--color-blue-light);
  --g-on-accent: var(--color-night);
  --g-accent-soft: rgb(var(--rgb-blue-light) / 0.34);
  --g-accent-ring: rgb(var(--rgb-blue-light) / 0.5);
  --g-ok: var(--color-green-light);
  --g-ok-soft: rgb(124 200 88 / 0.22);
  --g-on-ok: var(--color-night);
  --g-bad: #ff9b9b;
  --g-bad-soft: rgb(255 155 155 / 0.2);
  --g-on-bad: var(--color-night);
  --g-action-ring: color-mix(in srgb, var(--g-action) 35%, transparent);
  --g-hand: var(--color-blue-dark);
  --g-timer-track: rgb(var(--rgb-white) / 0.12);
  --g-timer-fill: var(--color-white);
  --g-timer-fill-rgb: var(--rgb-white);
  --g-timer-text: var(--color-white);
  --g-timer-tick: var(--color-night);
  --g-timer-low: var(--color-orange);
  --g-timer-low-rgb: var(--rgb-orange);
  --g-focus: var(--color-white);
  --g-scrim-top: rgb(var(--rgb-footer-night) / 0.65);
  --g-scrim-bottom: rgb(var(--rgb-footer-night) / 0.85);
  --g-more: rgb(var(--rgb-footer-night) / 0.75);
  --g-card-scrim-rgb: var(--rgb-footer-night);
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.85);
  // Каналы RGB общие с карточкой темы: плотность результата не зависит от поддержки color-mix.
  --g-result-scrim: rgb(var(--g-card-scrim-rgb) / 0.78);
  --g-result-detail: rgb(var(--g-card-scrim-rgb) / 0.32);

  @supports (color: color-mix(in srgb, red 38%, transparent)) {
    --g-result-detail: color-mix(in srgb, var(--g-surface) 38%, transparent);
  }

  --player-rail-width: 0px;

  position: relative;
  display: flex;
  flex-direction: column;
  height: calc(100vh - var(--header-height));
  height: calc(100dvh - var(--header-height));
  min-height: 420px;
  overflow: hidden;
  isolation: isolate;
  background: var(--color-night);
  color: var(--color-white);
  --focus-color: var(--g-focus);

  @include tablet {
    width: min(100% - 32px, calc((100vh - var(--header-height) - #{$window-margin}) * 4 / 3));
    width: min(100% - 32px, calc((100dvh - var(--header-height) - #{$window-margin}) * 4 / 3));
    height: auto;
    min-height: 0;
    margin: 16px auto;
    aspect-ratio: 4 / 3;
    border-radius: var(--radius-l);
    box-shadow: 0 10px 30px rgb(var(--rgb-night) / 0.28);
  }

  @include desktop {
    width: min(100% - #{$window-side-desktop * 2}, calc((100vh - var(--header-height) - #{$window-margin}) * 16 / 9));
    width: min(100% - #{$window-side-desktop * 2}, calc((100dvh - var(--header-height) - #{$window-margin}) * 16 / 9));
    margin: 24px auto;
    aspect-ratio: 16 / 9;
  }

  @include phone-landscape {
    width: 100%;
    height: calc(100vh - var(--header-height));
    height: calc(100dvh - var(--header-height));
    min-height: 220px;
    margin: 0;
    aspect-ratio: auto;
    border-radius: 0;
    box-shadow: none;
  }

  &:fullscreen {
    width: 100%;
    height: 100%;
    margin: 0;
    aspect-ratio: auto;
    border-radius: 0;
  }
}

.intro-player--light {
  --g-text: var(--color-text);
  --g-muted: #3b4263;
  --g-surface: rgb(var(--rgb-white) / 0.62);
  --g-surface-hover: rgb(var(--rgb-white) / 0.82);
  --g-chip: rgb(var(--rgb-white) / 0.78);
  --g-line: rgb(var(--rgb-text) / 0.55);
  --g-divider: rgb(var(--rgb-text) / 0.22);
  --g-sticky: rgb(var(--rgb-white) / 0.96);
  --g-accent: var(--color-blue-dark);
  --g-on-accent: var(--color-white);
  --g-accent-soft: rgb(37 73 197 / 0.2);
  --g-accent-ring: rgb(var(--rgb-blue) / 0.38);
  --g-ok: #2f7a14;
  --g-ok-soft: rgb(70 135 43 / 0.2);
  --g-on-ok: var(--color-white);
  --g-bad: #c73a3a;
  --g-bad-soft: rgb(199 58 58 / 0.16);
  --g-on-bad: var(--color-white);
  --g-focus: var(--color-text);
  --g-timer-track: rgb(var(--rgb-blue) / 0.12);
  --g-timer-fill: var(--color-blue);
  --g-timer-fill-rgb: var(--rgb-blue);
  --g-timer-text: var(--color-blue-dark);
  --g-timer-tick: var(--color-blue-dark);
  --g-timer-low-rgb: 161 59 90;
  --g-timer-low: rgb(var(--g-timer-low-rgb));
  --g-scrim-top: rgb(var(--rgb-white) / 0.45);
  --g-scrim-bottom: rgb(var(--rgb-white) / 0.72);
  --g-more: rgb(var(--rgb-white) / 0.8);
  --g-card-scrim-rgb: var(--rgb-white);
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.9);
}

// Колонка с таймером на широком экране лежит поверх левого поля слота
.intro-player--timer {
  @include tablet {
    --player-rail-width: 84px;
  }

  @include desktop {
    --player-rail-width: 128px;
  }

  @include phone-landscape {
    --player-rail-width: 84px;
  }

  &:fullscreen {
    @include desktop {
      --player-rail-width: 144px;
    }
  }
}

.intro-player__pcb {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: url($board-white) 0 0 / #{$board-tile-size} auto repeat;
  -webkit-mask-image:
    radial-gradient(ellipse 85% 38% at 100% 0%, #000 0%, transparent 100%),
    radial-gradient(ellipse 90% 34% at 0% 100%, #000 0%, transparent 100%);
  mask-image:
    radial-gradient(ellipse 85% 38% at 100% 0%, #000 0%, transparent 100%),
    radial-gradient(ellipse 90% 34% at 0% 100%, #000 0%, transparent 100%);
}

.intro-player__video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;

  &--hidden {
    visibility: hidden;
  }
}

.intro-player__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(var(--g-scrim-top), var(--g-scrim-bottom));
}

.intro-player--stereometry {
  --glass: 255 255 255;
  --g-text: #242744;
  --g-muted: #60617d;
  --g-line: #b5b3ca;
  --g-surface: var(--color-white);
  --g-surface-hover: #f7efe7;
  --g-accent: #685785;
  --g-accent-soft: rgb(104 87 133 / 0.14);
  --g-accent-ring: rgb(104 87 133 / 0.28);
  --g-ok: #246412;
  --g-bad: #a22323;
  --g-timer-track: rgb(104 87 133 / 0.14);
  --g-timer-fill: #685785;
  --g-timer-fill-rgb: 104 87 133;
  --g-timer-text: #242744;
  --g-timer-tick: #685785;
  --g-card-scrim-rgb: 255 250 243;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb));
  --g-sticky: var(--g-card-scrim);
  --entrance-bleed: 0px;
  --entrance-bg: var(--g-card-scrim);
  --entrance-padding: 14px 14px 22px;
  --entrance-radius: var(--radius-l);
  --entrance-shadow: inset 0 0 0 2px var(--color-white), 0 4px 0 #eae2df, 0 12px 30px rgb(var(--rgb-night) / 0.13);

  background: var(--g-card-scrim);

  .intro-player__scrim {
    background: radial-gradient(ellipse at center, rgb(var(--rgb-white) / 0.86) 28%, transparent 76%);
    transition: opacity 0.6s ease;

    &--hidden {
      opacity: 0;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  @include tablet {
    --entrance-padding: 20px 24px 28px;
    --entrance-radius: var(--radius-xl);
  }
}

.intro-player--stereometry-result {
  --g-accent: var(--g-text);

  :deep([class$='__percent']) {
    color: var(--g-text);
    letter-spacing: -0.03em;
  }

  :deep([class$='__grade']) {
    padding: 8px 20px;
    border: 0;
    border-radius: var(--radius-m);
    background: #d8ebff;
    box-shadow: inset 0 0 0 1.5px rgb(114 146 204 / 0.45);
    color: var(--g-text);
  }

  :deep([class$='__again']) {
    width: auto;
    min-width: 200px;
    max-width: 100%;
    min-height: 52px;
    padding: 10px 24px;
    border: 0;
    border-radius: var(--radius-m);
    background: var(--g-action);
    box-shadow: none;
    color: var(--g-text);
    font-family: var(--font-body);
    font-size: var(--text-l);
    font-weight: 700;

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: var(--g-action);
        box-shadow: inset 0 0 0 100vmax rgb(0 0 0 / 0.06);
      }
    }

    &:active:not(:disabled) {
      background: var(--g-action);
      box-shadow: inset 0 0 0 100vmax rgb(0 0 0 / 0.12);
      transform: scale(0.99);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :deep([class$='__again']:active:not(:disabled)) {
      transform: none;
    }
  }
}

.intro-player--probability {
  --probability-center: rgb(8 9 12 / 0.94);
  --probability-edge: rgb(8 9 12 / 0.26);
  --g-text: #f5f6f8;
  --g-muted: rgb(var(--rgb-white) / 0.8);
  --g-surface: rgb(var(--rgb-white) / 0.09);
  --g-surface-hover: rgb(var(--rgb-white) / 0.17);
  --g-chip: rgb(var(--rgb-white) / 0.13);
  --g-line: rgb(var(--rgb-white) / 0.34);
  --g-divider: rgb(var(--rgb-white) / 0.16);
  --g-sticky: #131517;
  --g-accent: var(--color-white);
  --g-on-accent: #141518;
  --g-accent-soft: rgb(var(--rgb-white) / 0.18);
  --g-accent-ring: rgb(var(--rgb-white) / 0.28);
  --g-timer-track: rgb(var(--rgb-white) / 0.14);
  --g-timer-fill: var(--color-white);
  --g-timer-fill-rgb: var(--rgb-white);
  --g-timer-text: var(--color-white);
  --g-timer-tick: #141518;
  --g-card-scrim-rgb: 16 17 20;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.86);
  --g-more: rgb(16 17 20 / 0.75);

  &.intro-player--light {
    --probability-center: rgb(255 255 255 / 0.95);
    --probability-edge: rgb(249 250 255 / 0.32);
    --g-text: #141518;
    --g-muted: #4a4e5e;
    --g-surface: rgb(var(--rgb-white) / 0.78);
    --g-surface-hover: rgb(20 21 24 / 0.07);
    --g-chip: rgb(var(--rgb-white) / 0.88);
    --g-line: rgb(20 21 24 / 0.32);
    --g-divider: rgb(20 21 24 / 0.14);
    --g-sticky: rgb(255 255 255 / 0.96);
    --g-accent: #141518;
    --g-on-accent: var(--color-white);
    --g-accent-soft: rgb(20 21 24 / 0.1);
    --g-accent-ring: rgb(20 21 24 / 0.22);
    --g-ok: #246412;
    --g-bad: #a22323;
    --g-focus: #141518;
    --g-timer-track: rgb(20 21 24 / 0.12);
    --g-timer-fill: #141518;
    --g-timer-fill-rgb: 20 21 24;
    --g-timer-text: #141518;
    --g-timer-tick: #141518;
    --g-card-scrim-rgb: 255 255 255;
    --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.88);
    --g-more: rgb(var(--rgb-white) / 0.8);
  }

  .intro-player__scrim {
    background: radial-gradient(ellipse at center, var(--probability-center) 36%, var(--probability-edge) 100%);
  }
}

.intro-player--universe {
  --glass: 20 28 48;
  --g-text: #f1f5ff;
  --g-muted: #b7c9e2;
  --g-surface: rgb(28 43 66 / 0.76);
  --g-surface-hover: rgb(45 66 96 / 0.86);
  --g-line: rgb(157 191 235 / 0.46);
  --g-divider: rgb(157 191 235 / 0.2);
  --g-accent: #d3ecff;
  --g-accent-soft: rgb(145 187 239 / 0.18);
  --g-scrim-top: rgb(4 9 23 / 0.06);
  --g-scrim-bottom: rgb(4 9 23 / 0.18);
  --g-card-scrim-rgb: 7 14 32;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.78);
  --g-sticky: #0b1425;
  --entrance-bg: var(--g-card-scrim);
  --entrance-bleed: 0px;
  --entrance-padding: 16px 16px 20px;
  --entrance-radius: var(--radius-l);
  --entrance-shadow: 0 0 0 1px rgb(157 191 235 / 0.38), 0 12px 36px rgb(0 3 12 / 0.35);

  @include tablet {
    --entrance-padding: 24px 24px 28px;
  }

  :deep(.quiz-play:has(.play-question)) {
    @include desktop {
      max-width: 840px;
    }
  }
}

.intro-player--beyond-the-page {
  --glass: 24 34 50;
  --g-surface-hover: rgb(45 58 78 / 0.9);
  --g-accent: #ead2ab;
  --g-accent-soft: rgb(234 210 171 / 0.14);
  --g-accent-ring: rgb(234 210 171 / 0.5);
  --g-line: rgb(234 210 171 / 0.54);
  --g-card-scrim-rgb: 12 22 37;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.94);
  --g-sticky: var(--g-card-scrim);
  --g-scrim-top: transparent;
  --g-scrim-bottom: transparent;

  background: #0c1625;

  .intro-player-fade-enter-active {
    transition: none;
  }

  .intro-player__control,
  .intro-player__skip {
    background: var(--g-card-scrim);
    border-radius: var(--radius-pill);
  }
}

.intro-player--butterfly,
.intro-player--sunny-desk,
.intro-player--blossom {
  --glass: 255 253 246;
  --glass-density: 0.8;
  --g-text: #243e30;
  --g-muted: #5c5a49;
  --g-surface: #fffdf6;
  --g-surface-hover: #f5ead6;
  --g-chip: #fffdf6;
  --g-line: #8f7f66;
  --g-divider: rgb(143 127 102 / 0.34);
  --g-accent: #8a4b1f;
  --g-accent-soft: #f4e2c8;
  --g-accent-ring: rgb(138 75 31 / 0.3);
  --g-focus: #243e30;
  --g-timer-track: rgb(138 75 31 / 0.14);
  --g-timer-fill: #8a4b1f;
  --g-timer-fill-rgb: 138 75 31;
  --g-timer-text: #243e30;
  --g-timer-tick: #8a4b1f;
  --g-card-scrim-rgb: 255 251 242;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.95);
  --g-sticky: #fffbf2;
  --g-more: rgb(255 251 242 / 0.8);
  --g-scrim-top: transparent;
  --g-scrim-bottom: transparent;
  --entrance-bleed: 0px;
  --entrance-bg: var(--g-card-scrim);
  --entrance-padding: 14px 14px 18px;
  --entrance-radius: var(--radius-l);
  --entrance-shadow: 0 0 0 1px rgb(143 127 102 / 0.5), 0 12px 45px rgb(67 51 32 / 0.16);

  background: #d9a76c;

  @include tablet {
    --entrance-padding: 20px 24px 26px;
  }

  // Карточка вопроса внизу: над ней видны бабочки, вершина горы или цветы. Длинный вопрос листается
  :deep(.quiz-play .play-question) {
    margin-block: auto 0;

    @include tablet-or-phone-landscape {
      margin-block: auto;
    }
  }

  // Карточка уже окна: по краям виден рисунок. Доля считается от всего окна, поля слота возвращаются
  :deep(.quiz-play:has(.play-question)) {
    padding: 8px 4px;

    @include phone-landscape {
      width: calc((100% + 2 * var(--player-pad-start)) * 0.56);
    }

    @include tablet {
      width: calc((100% + 2 * var(--player-pad-start)) * 0.56);
      padding: 16px 0 24px;
    }

    @include desktop {
      width: calc((100% + 2 * var(--player-pad-start)) * 0.5);
      max-width: 860px;
    }
  }

  :deep(.play-question__text) {
    margin-top: 4px;
    font-size: var(--text-xl);

    @include tablet {
      font-size: var(--text-2xl);
    }

    @include desktop {
      font-size: var(--text-4xl);
    }
  }

  :deep(.play-question__options) {
    @include tablet {
      gap: 12px;
    }
  }

  :deep(.play-question__option:not(.play-question__option--image)) {
    min-height: 60px;
    padding: 8px 4px;
    font-size: var(--text-m);

    @include tablet-or-phone-landscape {
      padding: 8px 10px;
    }

    @include desktop {
      min-height: 72px;
      font-size: var(--text-xl);
    }
  }

  // Сначала бабочки взлетают, потом появляется итог. Без холста взлёта нет — ждать нечего
  &:has(:deep(.butterfly-scene__canvas)) .intro-player__content > :deep(* > :is([class*='-result']:not([class*='__']), .puzzle-play__result)) {
    animation: butterfly-result 1.16s cubic-bezier(0.22, 0.61, 0.36, 1) 1.41s backwards;

    @media (prefers-reduced-motion: reduce) {
      animation: none;
    }
  }

  // С клавиатуры фокус сразу на итоге, прятать его нельзя. Анимацию не отключаем: после ухода фокуса она началась бы заново
  &:has(:deep(:focus-visible)) .intro-player__content > :deep(* > :is([class*='-result']:not([class*='__']), .puzzle-play__result)) {
    opacity: 1 !important;
    transform: none !important;
    pointer-events: auto !important;
  }

  // Таймер стоит на рисунке: без подложки цифры теряются
  .intro-player__timer :deep(.play-timer__dial) {
    @include tablet-or-phone-landscape {
      border-radius: var(--radius-pill);
      background: var(--g-card-scrim);
      box-shadow: 0 0 0 8px var(--g-card-scrim);
    }
  }

  .intro-player__control {
    background-color: var(--g-card-scrim);
  }

  .intro-player-fade-enter-active {
    transition: none;
  }
}

// Подъём не больше нижнего поля слота: иначе прокрутка появилась бы на время анимации
@keyframes butterfly-result {
  from {
    opacity: 0;
    transform: translateY(32px);
    pointer-events: none;
  }
}

.intro-player--butterfly {
  --g-ok: #246412;
  --g-bad: #a22323;

  :deep(:is(.group-sort-board__check, .anagram-board__action):disabled) {
    background: #e3d3c0;
    color: #5a4636;
    opacity: 1;
  }
}

.intro-player--sunny-desk {
  --glass: 240 245 255;
  --glass-density: 0.72;
  --g-text: #242a40;
  --g-muted: #3b4263;
  --g-surface: #f0f5ff;
  --g-surface-hover: #e4edff;
  --g-chip: #f0f5ff;
  --g-line: #5f77b3;
  --g-divider: rgb(95 119 179 / 0.34);
  --g-accent: #2549c5;
  --g-accent-soft: #dbe6ff;
  --g-accent-ring: rgb(37 73 197 / 0.3);
  --g-ok: #246412;
  --g-bad: #a22323;
  --g-focus: #242a40;
  --g-timer-track: rgb(37 73 197 / 0.14);
  --g-timer-fill: #2549c5;
  --g-timer-fill-rgb: 37 73 197;
  --g-timer-text: #242a40;
  --g-timer-tick: #2549c5;
  --g-card-scrim-rgb: 255 254 250;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.94);
  --g-sticky: #fffefa;
  --g-more: rgb(255 254 250 / 0.8);
  --entrance-shadow: 0 0 0 1px #ffffff, 0 12px 32px rgb(51 37 33 / 0.17);

  background: #2f6d8f;
}

.intro-player--blossom {
  --glass: 255 241 242;
  --glass-density: 0.72;
  --g-text: #3b2430;
  --g-muted: #5f4050;
  --g-surface: #fff1f2;
  --g-surface-hover: #ffe3e7;
  --g-chip: #fff1f2;
  --g-line: #a9728a;
  --g-divider: rgb(169 114 138 / 0.34);
  --g-accent: #a3305c;
  --g-accent-soft: #fbdbe4;
  --g-accent-ring: rgb(163 48 92 / 0.3);
  --g-ok: #246412;
  --g-bad: #a22323;
  --g-focus: #3b2430;
  --g-timer-track: rgb(163 48 92 / 0.14);
  --g-timer-fill: #a3305c;
  --g-timer-fill-rgb: 163 48 92;
  --g-timer-text: #3b2430;
  --g-timer-tick: #a3305c;
  --g-card-scrim-rgb: 255 252 250;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.94);
  --g-sticky: #fffcfa;
  --g-more: rgb(255 252 250 / 0.8);
  --entrance-shadow: 0 0 0 1px #ffffff, 0 12px 32px rgb(70 28 44 / 0.17);

  background: #e9a08d;
}

.intro-player--sunny-desk,
.intro-player--blossom {
  // На планшете карточка тоже внизу: по центру она закрыла бы вершину горы или солнце
  :deep(.quiz-play .play-question) {
    @include tablet {
      margin-block: auto 0;
    }

    @include desktop {
      margin-block: auto;
    }
  }

  // Эти кнопки стоят прямо на картинке: полупрозрачная надпись на ней теряется
  :deep(:is(.group-sort-board__check, .anagram-board__action):disabled) {
    background: var(--g-accent-soft);
    color: var(--g-muted);
    opacity: 1;
  }

  // Полоса закрыла бы верх картинки. Нужна она, только когда под ней листается задание
  &:not(.intro-player--scrollable) {
    .intro-player__bar {
      border-bottom-color: transparent;
      background: transparent;
    }

    .intro-player__timer :deep(.play-timer__dial) {
      border-radius: var(--radius-pill);
      background: var(--g-card-scrim);
      box-shadow: 0 0 0 8px var(--g-card-scrim);
    }
  }
}

.intro-player--blossom {
  :deep(:is(.group-sort-board__check, .anagram-board__action):disabled) {
    background: #f6c9d3;
  }

  // Эти строки стоят прямо на закате: без подложки контраст ниже 4.5:1
  :deep(:is(.rank-order-board__summary, .ws-board__error)) {
    padding: 4px 10px;
    border-radius: var(--radius-m);
    background: var(--g-surface);
  }
}

.intro-player--knowledge-engine {
  --glass: 41 45 50;
  --glass-density: 0.76;
  --engine-graphite: 16 18 22;
  --engine-gold: 198 166 107;
  --g-text: #e2e5e8;
  --g-muted: #b8c0c8;
  --g-surface: #292d32;
  --g-surface-hover: #383d44;
  --g-chip: var(--g-surface-hover);
  --g-line: #a68a54;
  --g-divider: rgb(var(--engine-gold) / 0.3);
  --g-sticky: #101216;
  --g-accent: #c6a66b;
  --g-on-accent: #101216;
  --g-accent-soft: rgb(var(--engine-gold) / 0.16);
  --g-accent-ring: rgb(var(--engine-gold) / 0.36);
  --g-timer-fill: var(--g-accent);
  --g-timer-fill-rgb: var(--engine-gold);
  --g-timer-tick: var(--g-sticky);
  --g-card-scrim-rgb: var(--engine-graphite);
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.94);
  --g-more: rgb(var(--engine-graphite) / 0.85);
  --g-scrim-top: transparent;
  --g-scrim-bottom: transparent;

  background: #101216;
}

.intro-player--chalkboard {
  --glass: 24 61 50;
  --slate: 16 43 37;
  --chalk: 242 240 232;
  --g-text: #f2f0e8;
  --g-muted: #d7ddd5;
  --g-surface: rgb(var(--chalk) / 0.09);
  --g-surface-hover: rgb(var(--chalk) / 0.17);
  --g-chip: #244b3e;
  --g-line: rgb(var(--chalk) / 0.59);
  --g-divider: rgb(var(--chalk) / 0.26);
  --g-sticky: #102b25;
  --g-accent: var(--g-text);
  --g-on-accent: var(--g-sticky);
  --g-accent-soft: rgb(var(--chalk) / 0.21);
  --g-accent-ring: rgb(var(--chalk) / 0.37);
  --g-timer-fill: var(--g-text);
  --g-timer-fill-rgb: var(--chalk);
  --g-timer-tick: var(--g-sticky);
  --g-card-scrim-rgb: var(--slate);
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.93);
  --g-more: rgb(var(--slate) / 0.89);
  --g-scrim-top: transparent;
  --g-scrim-bottom: transparent;

  background: #183d32;

  .intro-player__skip,
  .intro-player__control {
    background-color: var(--g-card-scrim);
  }

  .intro-player__top {
    min-height: $bar-height;
    padding: $bar-pad $game-corner-gap 0 calc(2 * #{$control-size-bar} + #{$control-gap-bar} + 2 * #{$game-corner-gap});

    &--no-controls {
      padding-left: $game-corner-gap;
    }
  }

  .intro-player__skip {
    min-height: $control-size-bar;
    padding-inline: 12px;
    max-width: 100%;
    white-space: normal;
  }

  .intro-player__content {
    --player-pad-start: max(calc(8px + var(--player-rail-width)), 6%);
    --player-pad-end: 6%;
  }

  .intro-player__controls:not(.intro-player__controls--bar) {
    top: $bar-pad;
    right: auto;
    bottom: auto;
    left: $game-corner-gap;
    gap: $control-gap-bar;

    .intro-player__control {
      width: $control-size-bar;
      height: $control-size-bar;
    }

    .intro-player__icon {
      width: $control-icon-bar;
      height: $control-icon-bar;
    }
  }

  @include tablet-or-phone-landscape {
    --chalkboard-control-inset: 6.5%;

    .intro-player__top {
      padding-inline: $game-corner-gap var(--chalkboard-control-inset);
    }

    .intro-player__controls,
    .intro-player__controls:not(.intro-player__controls--bar) {
      top: 50%;
      right: var(--chalkboard-control-inset);
      bottom: auto;
      left: auto;
      flex-direction: column;
      gap: $game-corner-gap;
      transform: translateY(-50%);

      .intro-player__control {
        width: $control-size-wide;
        height: $control-size-wide;
      }

      .intro-player__icon {
        width: 26px;
        height: 26px;
      }
    }

    .intro-player__content {
      --player-pad-start: max(calc(var(--chalkboard-control-inset) + #{$control-size-wide + $game-corner-gap}), calc(#{$rail-gap} + var(--player-rail-width)));
      --player-pad-end: var(--player-pad-start);
      --player-controls-room: var(--player-pad-end);
    }
  }

  @include phone-landscape {
    .intro-player__top {
      padding-inline-end: $game-corner-gap;
    }

    .intro-player__timer {
      left: var(--chalkboard-control-inset);
    }

    .intro-player__content {
      // Таймера на итоге нет, а кнопки справа остаются: поле не заходит под них
      --player-pad-start: calc(var(--chalkboard-control-inset) + max(var(--player-rail-width), #{$control-size-wide + $game-corner-gap}));
    }
  }
}

.intro-player--chalkboard,
.intro-player--knowledge-engine {
  .intro-player__top {
    z-index: var(--z-player-controls);

    &--revealing {
      position: absolute;
      inset: 0 0 auto;
    }
  }

  .intro-player-fade-enter-active {
    transition: none;
  }
}

.intro-player--cube {
  --glass: 32 42 59;
  --g-accent: #ffc65c;
  --g-accent-soft: rgb(255 198 92 / 0.14);
  --g-line: rgb(216 184 125 / 0.78);
  --g-card-scrim-rgb: 13 17 28;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.94);
  --g-sticky: var(--g-card-scrim);
  --g-surface: rgb(32 42 59 / 0.96);
  --g-surface-hover: rgb(53 67 84 / 0.96);
  --g-scrim-top: rgb(2 6 16 / 0.08);
  --g-scrim-bottom: rgb(2 6 16 / 0.18);

  .intro-player-fade-enter-active {
    transition: none;
  }
}

.intro-player--sands-of-time {
  --glass: 40 32 26;
  --sands-bar: #{$bar-height};
  --g-text: #f6eedf;
  --g-muted: rgb(246 238 223 / 0.8);
  --g-accent: #e6c48c;
  --g-on-accent: #231b13;
  --g-accent-soft: rgb(230 196 140 / 0.16);
  --g-accent-ring: rgb(230 196 140 / 0.36);
  --g-line: rgb(214 178 122 / 0.58);
  --g-divider: rgb(214 178 122 / 0.24);
  --g-card-scrim-rgb: 30 26 23;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.93);
  --g-sticky: #1e1a17;
  --g-surface: rgb(54 44 35 / 0.94);
  --g-surface-hover: rgb(76 62 48 / 0.96);
  --g-scrim-top: transparent;
  --g-scrim-bottom: transparent;
  --g-more: rgb(20 18 16 / 0.75);

  background: #1b1917;

  @include tablet {
    --sands-bar: 0px;
  }

  @include phone-landscape {
    --sands-bar: 0px;
  }

  .intro-player__content:has(.play-question) {
    display: flex;
    flex-direction: column;

    @include tablet {
      padding-bottom: $game-corner-gap;
    }
  }

  :deep(.quiz-play:has(.play-question)) {
    flex: none;
    width: 88%;
    min-height: auto;
    margin: auto;
    padding: 16px 0;
    text-align: center;
    text-shadow: 0 1px 5px #1a120b;

    @include phone-landscape {
      width: 70%;
    }

    @include tablet {
      width: 68%;
    }
  }

  :deep(.play-question__text) {
    margin-top: 0;
    font-size: var(--text-xl);
    text-wrap: balance;

    @include tablet {
      font-size: var(--text-2xl);
    }

    @include desktop {
      font-size: var(--text-4xl);
    }
  }

  :deep(.play-question__option:not(.play-question__option--image)) {
    min-height: 68px;
    padding: 8px;
    font-size: var(--text-m);

    @include desktop {
      min-height: 80px;
      font-size: var(--text-xl);
    }
  }

  .intro-player-fade-enter-active {
    transition: none;
  }
}

.intro-player--crystallization {
  --glass: 34 46 72;
  --g-text: #eaf1fc;
  --g-muted: rgb(234 241 252 / 0.8);
  --g-accent: #b9d3f7;
  --g-on-accent: #0f1a2e;
  --g-accent-soft: rgb(185 211 247 / 0.16);
  --g-accent-ring: rgb(185 211 247 / 0.36);
  --g-line: rgb(168 194 232 / 0.58);
  --g-divider: rgb(168 194 232 / 0.24);
  --g-card-scrim-rgb: 13 19 34;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.93);
  --g-sticky: #0d1322;
  --g-surface: rgb(34 46 72 / 0.94);
  --g-surface-hover: rgb(48 64 98 / 0.94);
  --g-scrim-top: rgb(8 12 22 / 0.12);
  --g-scrim-bottom: rgb(8 12 22 / 0.34);
  --g-more: rgb(8 12 22 / 0.75);

  background: #0b0f1a;

  .intro-player-fade-enter-active {
    transition: none;
  }
}

.intro-player--matrix {
  --g-accent: #8ef3c7;
  --g-accent-soft: rgb(70 207 151 / 0.14);
  --g-line: rgb(142 243 199 / 0.36);
  --g-card-scrim-rgb: 2 19 15;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.88);
  --g-sticky: var(--g-card-scrim);
  --g-scrim-top: rgb(1 10 8 / 0.10);
  --g-scrim-bottom: rgb(1 10 8 / 0.32);
  --g-surface: rgb(19 64 49 / 0.64);
  --g-surface-hover: rgb(27 96 73 / 0.83);

  .intro-player-fade-enter-active {
    transition: none;
  }

  :deep(.entrance-card) {
    outline: 1px solid var(--g-line);
    outline-offset: 6px;
    border-radius: var(--radius-l);
  }
}

// Сообщения во время игры — на карточке: прямо на картинке текст не читается.
.intro-player--stereometry,
.intro-player--probability,
.intro-player--mechanics,
.intro-player--nature-of-light,
.intro-player--cube,
.intro-player--sands-of-time,
.intro-player--crystallization,
.intro-player--universe,
.intro-player--beyond-the-page,
.intro-player--butterfly,
.intro-player--sunny-desk,
.intro-player--blossom {
  .intro-player__content > :deep(* > :is([class$='__status'], [class$='__state'], [class$='__loading'], .puzzle-play__problem)) {
    padding: 22px 18px;
    border-radius: var(--radius-l);
    background: var(--g-card-scrim);
    box-shadow: var(--entrance-shadow, inset 0 0 0 1px var(--g-divider));
  }


  // Сообщения растянуты на всю высоту: карточка нужна по размеру текста
  .intro-player__content > :deep(* > [class$='__state']) {
    flex: none;
    margin-block: auto;
  }

  // Подписи над карточкой стоят прямо на картинке
  :deep(:is(.crossword-board__progress, .anagram-board__progress, .anagram-board__top .play-timer)) {
    padding: 4px 10px;
    border-radius: var(--radius-pill);
    background: var(--g-card-scrim);
    color: var(--g-text);
  }
}

// Кристаллы, цифры и летящие буквы: на них теряются подсказки над сеткой, условие и подписи карточек
.intro-player--crystallization,
.intro-player--cube,
.intro-player--beyond-the-page {
  --entrance-bleed: 0px;
  --entrance-bg: var(--g-card-scrim);
  --entrance-padding: 14px 14px 18px;
  --entrance-radius: var(--radius-l);
  --entrance-shadow: inset 0 0 0 1px var(--g-divider);

  @include tablet {
    --entrance-padding: 20px 24px 26px;
  }
}

// На вертикальном телефоне кубики лежат по краям и тексту не мешают
.intro-player--probability {
  @include tablet-or-phone-landscape {
    --entrance-bleed: 0px;
    --entrance-bg: var(--g-card-scrim);
    --entrance-padding: 20px 24px 26px;
    --entrance-radius: var(--radius-l);
    --entrance-shadow: inset 0 0 0 1px var(--g-divider);
  }
}

.intro-player--probability,
.intro-player--cube,
.intro-player--beyond-the-page,
.intro-player--chalkboard {
  .intro-player__timer :deep(.play-timer__dial) {
    @include tablet-or-phone-landscape {
      border-radius: var(--radius-pill);
      background: var(--g-card-scrim);
      box-shadow: 0 0 0 8px var(--g-card-scrim);
    }
  }
}

.intro-player--crystallization .intro-player__skip {
  background: var(--g-card-scrim);
}

// «Да/нет»: карточки полупрозрачные, картинка видна. Плотности хватает на контраст 4.5:1 над любым местом картинки
.intro-player--stereometry,
.intro-player--nature-of-light,
.intro-player--butterfly,
.intro-player--sunny-desk,
.intro-player--blossom,
.intro-player--cube,
.intro-player--sands-of-time,
.intro-player--crystallization,
.intro-player--universe,
.intro-player--beyond-the-page,
.intro-player--chalkboard,
.intro-player--knowledge-engine {
  :deep(.true-false-play__screen) {
    --g-surface: rgb(var(--glass) / var(--glass-density, 0.72));
    --g-accent-soft: color-mix(in srgb, var(--g-accent) 20%, rgb(var(--glass) / 0.85));
    --g-ok-soft: color-mix(in srgb, var(--g-ok) 20%, rgb(var(--glass) / 0.85));
    --g-bad-soft: color-mix(in srgb, var(--g-bad) 20%, rgb(var(--glass) / 0.85));
    --entrance-bg: transparent;
    --entrance-shadow: none;
    --entrance-padding: 0;
  }

  :deep(:is(.statement-card, .answer-buttons__button, .true-false-play__hint)) {
    backdrop-filter: blur(3px);
  }

  :deep(.true-false-play__hint) {
    width: fit-content;
    margin-inline: auto;
    padding: 4px 14px;
    border-radius: var(--radius-pill);
    background: var(--g-surface);
    color: var(--g-text);
  }
}

// Результат проступает, когда порыв лепестков (BlossomGust) доходит до середины
.intro-player--blossom-result .intro-player__content {
  @media (prefers-reduced-motion: no-preference) {
    animation: intro-player-blossom-result 1.5s ease both;

    // С клавиатуры фокус уже на результате: он виден сразу. Перекрываем, а не отключаем: иначе анимация пойдёт заново
    &:has(:deep(:focus-visible)) {
      opacity: 1 !important;
      pointer-events: auto !important;
    }
  }
}

@keyframes intro-player-blossom-result {
  0%,
  40% {
    opacity: 0;
    pointer-events: none;
  }
}

// Результат наследует палитру выбранной темы, включая кнопку повторного прохождения.
.intro-player--universe-result {
  --g-accent: #d3ecff;
  --g-accent-soft: rgb(145 187 239 / 0.18);
  --g-line: rgb(160 195 240 / 0.48);
  --g-surface: rgb(7 14 32 / 0.76);

}

.intro-player--matrix-result {
  --g-accent: #9ff8cb;
  --g-accent-soft: rgb(70 207 151 / 0.18);
  --g-line: rgb(142 243 199 / 0.48);
  --g-surface: rgb(5 29 23 / 0.88);
  --g-ok: #95edb9;
  --g-ok-soft: rgb(70 207 151 / 0.22);

}

.intro-player--universe-result,
.intro-player--matrix-result {
  :deep([class$='__grade']) {
    padding: 8px 20px;
    border-radius: var(--radius-m);
    background: var(--g-accent-soft);
    box-shadow: inset 0 0 0 1px var(--g-line);
    color: var(--g-text);
  }
}

.intro-player--mechanics {
  --g-text: #f4f3f1;
  --g-muted: rgb(var(--rgb-white) / 0.76);
  --g-surface: rgb(var(--rgb-white) / 0.08);
  --g-surface-hover: rgb(var(--rgb-white) / 0.15);
  --g-line: rgb(var(--rgb-white) / 0.36);
  --g-divider: rgb(var(--rgb-white) / 0.16);
  --g-sticky: #15171b;
  --g-accent: #ffd6a3;
  --g-on-accent: #17181b;
  --g-accent-soft: rgb(255 214 163 / 0.2);
  --g-accent-ring: rgb(255 214 163 / 0.4);
  --g-card-scrim-rgb: 20 21 24;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb) / 0.9);
  --g-more: rgb(20 21 24 / 0.75);
  --entrance-bleed: 0px;
  --entrance-bg: var(--g-card-scrim);
  --entrance-padding: 20px 18px 24px;
  --entrance-radius: var(--radius-l);
  --entrance-shadow: inset 0 0 0 1px rgb(255 226 190 / 0.22), 0 24px 60px rgb(0 0 0 / 0.5);

  background: #15171b;

  // Лампа и механизмы по краям остаются видны, центр под карточкой спокойный
  .intro-player__scrim {
    background: radial-gradient(ellipse at center, rgb(18 19 22 / 0.5) 20%, rgb(18 19 22 / 0) 78%);
    animation: mechanics-scrim 1.2s ease both;

    @media (prefers-reduced-motion: reduce) {
      animation: none;
    }
  }

  // Таймер стоит там же, где горит лампа: без подложки белые цифры на ней не видны (контраст около 1:1)
  .intro-player__timer :deep(.play-timer__dial) {
    @include tablet-or-phone-landscape {
      border-radius: var(--radius-pill);
      background: var(--g-card-scrim);
      box-shadow: 0 0 0 8px var(--g-card-scrim);
    }
  }

  // Счётчик и стрелки игр стоят под карточкой, прямо на блестящих шарах: фон непрозрачный
  .intro-player__content :deep(:is([class*='__counter'], .crossword-board__finish, .ws-board__finish)) {
    --g-surface: #26272a;
    --g-surface-hover: #36373b;
  }
}

@keyframes mechanics-scrim {
  from {
    opacity: 0;
  }
}

// «Ледяное стекло»: единая светлая палитра обложки, интро и игры, радуга видна вокруг карточки
.intro-player--nature-of-light {
  --glass: 243 251 255;
  --glass-density: 0.84;
  --g-text: #163149;
  --g-muted: #3a566c;
  --g-surface: rgb(243 251 255 / 0.9);
  --g-surface-hover: #dcedf7;
  --g-chip: #eaf5fb;
  --g-line: #55778d;
  --g-divider: rgb(45 86 113 / 0.24);
  --g-accent: #285878;
  --g-on-accent: var(--color-white);
  --g-accent-soft: rgb(40 88 120 / 0.15);
  --g-accent-ring: rgb(40 88 120 / 0.3);
  --g-ok: #246412;
  --g-bad: #a22323;
  --g-focus: #163149;
  --g-timer-track: rgb(40 88 120 / 0.14);
  --g-timer-fill: #285878;
  --g-timer-fill-rgb: 40 88 120;
  --g-timer-text: #163149;
  --g-timer-tick: #285878;
  --g-card-scrim-rgb: 248 249 250;
  --g-card-scrim: rgb(var(--g-card-scrim-rgb));
  --g-sticky: #eaf5fb;
  --g-more: rgb(234 245 251 / 0.92);
  --entrance-bleed: 0px;
  --entrance-bg: rgb(243 251 255 / 0.84);
  --entrance-padding: 14px 14px 22px;
  --entrance-radius: var(--radius-l);
  --entrance-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.95), 0 18px 44px rgb(39 79 109 / 0.16);

  background: #a8c7d9;

  @include tablet {
    --entrance-padding: 20px 24px 28px;
    --entrance-radius: var(--radius-xl);
  }

  .intro-player__scrim {
    background: none;
  }

  // Элементы управления остаются читаемыми и поверх цветных лучей
  .intro-player__skip,
  .intro-player__control {
    background: var(--g-surface);
  }

  .intro-player__timer :deep(.play-timer__dial) {
    @include tablet-or-phone-landscape {
      border-radius: var(--radius-pill);
      background: var(--g-card-scrim);
      box-shadow: 0 0 0 8px var(--g-card-scrim);
    }
  }
}

// Одинаковая плотность полупрозрачной карточки результата для всех тем и типов заданий.
// Сводка и разбор используют оттенок темы, текст и кнопки не теряют непрозрачность.
.intro-player__content > :deep(* > :is(
  .play-result,
  .true-false-result,
  .short-answer-result,
  .combo-result,
  .matching-result,
  .fill-blanks-result,
  .group-sort-result,
  .anagram-result,
  .missing-letters-result,
  .rank-order-result,
  .crossword-result,
  .ws-result,
  .puzzle-play__result,
  .intro-result-preview-result
)) {
  --g-surface: var(--g-result-detail);

  padding: 22px 18px;
  border-radius: var(--radius-l);
  background: var(--g-result-scrim);
  box-shadow: var(--entrance-shadow, inset 0 0 0 1px var(--g-divider));
}

// «Открой пары»: у сводки уже собственная карточка, второй слой только закрыл бы картинку.
.intro-player__content :deep(.flip-pairs-result__summary) {
  background: var(--g-result-scrim);
}

// В итогах не наслаиваем плотное затемнение на карточку: фон темы виден и за её пределами.
.intro-player--result .intro-player__scrim {
  background: linear-gradient(transparent, rgb(var(--g-card-scrim-rgb) / 0.10));
  opacity: 1;
  animation: none;

  @supports (color: color-mix(in srgb, red 12%, transparent)) {
    background: linear-gradient(transparent, color-mix(in srgb, var(--g-card-scrim) 12%, transparent));
  }
}

.intro-player__cover-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.intro-player--probability-start {
  .intro-player__cover-backdrop {
    // Верхняя полоса приглушает кубики за прозрачной кнопкой «Пропустить» (контраст ≥ 8:1)
    background:
      linear-gradient(180deg, rgb(16 17 20 / 0.72) 0%, rgb(16 17 20 / 0.18) 26%, transparent 50%),
      radial-gradient(ellipse at center, rgb(16 17 20 / 0.42) 32%, rgb(16 17 20 / 0.12) 100%);
  }

  &.intro-player--light {
    .intro-player__cover-backdrop {
      background:
        linear-gradient(180deg, rgb(244 243 242 / 0.78) 0%, rgb(244 243 242 / 0.22) 26%, transparent 50%),
        radial-gradient(ellipse at center, rgb(244 243 242 / 0.45) 32%, rgb(244 243 242 / 0.1) 100%);
    }
  }
}

.intro-player--stereometry-start {
  .intro-player__cover-backdrop {
    background:
      linear-gradient(180deg, rgb(255 250 243 / 0.38) 0%, transparent 30%),
      var(--stereometry-poster-portrait) center / cover no-repeat;

    @media (orientation: landscape) {
      background:
        linear-gradient(180deg, rgb(255 250 243 / 0.34) 0%, transparent 28%),
        var(--stereometry-poster) center / cover no-repeat;
    }

    @include tablet {
      background:
        linear-gradient(180deg, rgb(255 250 243 / 0.34) 0%, transparent 28%),
        var(--stereometry-poster) center / cover no-repeat;
    }
  }

  &:fullscreen {
    @media (orientation: portrait) {
      .intro-player__cover-backdrop {
        background:
          linear-gradient(180deg, rgb(255 250 243 / 0.38) 0%, transparent 30%),
          var(--stereometry-poster-portrait) center / cover no-repeat;
      }
    }
  }
}

.intro-player__toolbar {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  min-height: 48px;
  background: var(--color-blue-dark);
  color: var(--color-white);
}

.intro-player__top {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  min-height: 52px;
  padding: 16px 20px 0;

  @include tablet {
    min-height: 60px;
    padding-right: 130px;
  }

  @include phone-landscape {
    position: absolute;
    top: 0;
    right: 0;
    z-index: var(--z-player-controls);
    padding: $game-corner-gap $game-corner-gap 0 0;
  }

  &--cover {
    @include phone-portrait {
      padding-left: $controls-edge + $control-size-wide + $game-corner-gap;

      .intro-player__skip {
        flex: 0 1 auto;
        white-space: normal;
      }
    }
  }
}

// Второстепенная кнопка: контур без заливки, чтобы не спорить с «Начать». Подсветка наведения — слой поверх заливки
.intro-player__skip {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 18px;
  white-space: nowrap;
  border: 2px solid var(--g-text);
  border-radius: var(--radius-pill);
  background-color: transparent;
  color: var(--g-text);
  font-family: var(--font-body);
  font-size: var(--text-m);
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: box-shadow 0.15s ease;

  // Подсветка — внутренняя тень во всю кнопку: ложится поверх подложки и плавно появляется
  @media (hover: hover) {
    &:hover {
      box-shadow: inset 0 0 0 100vmax var(--g-surface);
    }
  }

  &:active {
    box-shadow: inset 0 0 0 100vmax var(--g-surface-hover);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 3px;
  }

  &--scrim {
    background-color: var(--g-card-scrim);
  }
}

.intro-player__start {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  min-height: 0;
  padding: 16px 16px 24px;
  overflow-y: auto;

  @include tablet {
    padding: 8px 24px 20px;
  }

  @include phone-landscape {
    padding: 8px 24px;
  }
}

.intro-player__skip-icon,
.intro-player__icon {
  display: block;
  flex: none;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.intro-player__skip-icon {
  width: 22px;
  height: 22px;
  fill: currentcolor;
}

.intro-player__icon {
  width: 26px;
  height: 26px;

  &--small {
    width: 24px;
    height: 24px;
  }
}

// Звук и полный экран — всегда в правом нижнем углу, плоские контурные, как «Пропустить».
// Слот игры оставляет под ними место снизу, чтобы они не закрывали ответы
.intro-player__controls {
  position: absolute;
  right: $controls-edge;
  bottom: $controls-bottom;
  z-index: var(--z-player-controls);
  display: flex;
  gap: $controls-gap;

  @include tablet {
    bottom: $controls-bottom-wide;
  }

  &--cover {
    @include phone-portrait {
      top: $cover-top;
      right: auto;
      bottom: auto;
      left: $controls-edge;

      .intro-player__control {
        width: $control-size-wide;
        height: $control-size-wide;
      }
    }
  }

  &--bar {
    top: $bar-pad;
    right: $game-corner-gap;
    bottom: auto;
    gap: $control-gap-bar;

    .intro-player__control {
      width: $control-size-bar;
      height: $control-size-bar;
    }

    .intro-player__icon {
      width: $control-icon-bar;
      height: $control-icon-bar;
    }

    @include tablet {
      top: auto;
      right: $controls-edge;
      bottom: $controls-bottom-wide;
      gap: $controls-gap;

      .intro-player__control {
        width: $control-size-wide;
        height: $control-size-wide;
      }

      .intro-player__icon {
        width: 26px;
        height: 26px;
      }
    }

    @include phone-landscape {
      top: auto;
      right: $game-corner-gap;
      bottom: $game-corner-gap;
      flex-direction: column;
      gap: $game-corner-gap;

      .intro-player__control {
        width: $control-size-wide;
        height: $control-size-wide;
      }
    }
  }
}

.intro-player__bar {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: var(--z-player-bar);
  height: $bar-height;
  border-bottom: 1px solid var(--g-line);
  background: var(--g-sticky);

  @include tablet {
    display: none;
  }

  @include phone-landscape {
    display: none;
  }
}

.intro-player__control {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 2px solid var(--g-text);
  border-radius: 50%;
  background-color: transparent;
  color: var(--g-text);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: box-shadow 0.15s ease;

  @media (hover: hover) {
    &:hover {
      box-shadow: inset 0 0 0 100vmax var(--g-surface);
    }
  }

  &:active {
    box-shadow: inset 0 0 0 100vmax var(--g-surface-hover);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 3px;
  }

  &--scrim {
    background-color: var(--g-card-scrim);
  }

  @include tablet {
    width: $control-size-wide;
    height: $control-size-wide;
  }
}

// Телефон: таймер в левом верхнем углу, напротив кнопок. Широкий экран: в колонке слева
.intro-player__timer {
  position: absolute;
  top: 0;
  left: $game-corner-gap;
  z-index: var(--z-player-rail);
  display: flex;
  align-items: center;
  min-height: $bar-height;
  pointer-events: none;

  @include tablet {
    top: $game-corner-gap * 2;
    left: $rail-gap;
    width: calc(var(--player-rail-width) - #{$rail-gap});
    min-height: 0;
  }

  @include phone-landscape {
    top: $game-corner-gap * 2;
    left: $rail-gap;
    width: calc(var(--player-rail-width) - #{$rail-gap});
    min-height: 0;
  }
}

.intro-player__body {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

// Отступы слота доступны игре: нижняя полоса «Проверить» растягивается на всю ширину окна
// Телефон: сверху место под полосу с таймером и кнопками, снизу — под стрелку «листайте ниже».
// --player-controls-clearance — для нижних полос игр.
// Закреплённое в игре (лоток слов) отсчитывает top от верхнего отступа слота, то есть уже от низа полосы
.intro-player__content {
  --play-sticky-top: 0px;
  --player-pad-start: calc(8px + var(--player-rail-width));
  --player-pad-end: 8px;
  --player-controls-clearance: #{$slot-bottom-phone};

  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: $bar-height var(--player-pad-end) var(--player-controls-clearance) var(--player-pad-start);
  overflow-y: auto;
  // Полоса с таймером лежит поверх слота: фокус и прокрутка не прячут под неё начало задания
  scroll-padding-top: $bar-height;
  // Во время игры свайп по слоту не уводит страницу; после итога прокрутка доходит до подвала
  overscroll-behavior-y: contain;
  color: var(--g-text);
  scrollbar-color: rgb(var(--rgb-white) / 0.6) rgb(var(--rgb-white) / 0.08);
  scrollbar-width: thin;

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: -3px;
  }

  @include tablet {
    // Поля слева и справа одинаковые — с колонкой таймера задание остаётся по центру окна
    --player-pad-start: max(16px, calc(#{$rail-gap} + var(--player-rail-width)));
    --player-pad-end: var(--player-pad-start);
    --player-controls-clearance: #{$controls-clearance};
    // Сколько места справа занимают кнопки в углу (с зазором): нижние полосы игр не заходят под них
    --player-controls-room: #{$controls-edge + $controls-width-wide + $controls-gap};

    padding-top: $game-corner-gap;
    scroll-padding-top: 0;

    // Снизу оставлено место под кнопки в углу: такое же сверху, чтобы задание стояло по центру окна.
    // Высокому заданию отступ уступает место
    &::before {
      content: '';
      flex: 0 1 ($controls-clearance - $game-corner-gap);
    }

    // Нижняя полоса «Проверить» сама занимает место под кнопками
    &:has(:deep(.matching-board__footer), :deep(.fill-blanks-board__footer))::before {
      content: none;
    }
  }

  @include phone-landscape {
    --player-pad-start: max(#{$controls-column}, calc(#{$rail-gap} + var(--player-rail-width)));
    --player-pad-end: var(--player-pad-start);
    --player-controls-clearance: #{$slot-bottom-phone};
    --player-controls-room: var(--player-pad-end);

    padding-top: $game-corner-gap;
    scroll-padding-top: 0;

    &::before {
      content: none;
    }
  }
}

// Два класса — чтобы перекрыть min-height: 100% и flex у самих игр
.intro-player .intro-player__content > :slotted(*) {
  flex: 1 0 auto;
  min-height: 0;
}

.intro-player__content--released {
  overscroll-behavior-y: auto;
}

.intro-player__more {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: var(--z-player-more);
  height: 36px;
  background: linear-gradient(rgb(var(--rgb-white) / 0), var(--g-more));
  pointer-events: none;
}

.intro-player__more-button {
  position: absolute;
  bottom: 0;
  // Посередине стрелка легла бы на кнопки и текст. У края она узкая: в темах без рамки точки, за которые берут
  // карточки «Порядка», начинаются в 31px от края; зона касания вокруг точек частично остаётся под стрелкой
  left: 0;
  width: 28px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-pill);
  background: none;
  cursor: pointer;
  pointer-events: auto;

  @include tablet-or-phone-landscape {
    left: calc(50% - 22px);
    width: 44px;
  }

  @include phone-landscape {
    left: $game-corner-gap;
  }

  &::after {
    content: '';
    position: absolute;
    bottom: 14px;
    left: calc(50% - 5px);
    width: 10px;
    height: 10px;
    border-right: 3px solid var(--g-text);
    border-bottom: 3px solid var(--g-text);
    transform: rotate(45deg);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: -3px;
  }
}

.intro-player-fade-enter-active {
  transition: opacity 0.3s ease;
}

.intro-player-fade-enter-from {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .intro-player-fade-enter-active,
  .intro-player__scrim,
  .intro-player__skip,
  .intro-player__control {
    transition: none;
  }
}

.intro-player__rules-sheet {
  position: relative;
  min-width: 0;
  margin: 3px 4px 5px 0;
  padding: 14px 13px 15px 15px;
  border: 1px solid rgb(var(--rgb-blue) / 0.26);
  border-left: 2px solid rgb(var(--rgb-orange) / 0.7);
  border-radius: 4px 13px 15px 4px;
  background-color: var(--color-white);
  background-image:
    linear-gradient(to right, rgb(var(--rgb-blue) / 0.085) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(var(--rgb-blue) / 0.085) 1px, transparent 1px);
  background-size: 19px 19px;
  background-position: 7px 5px;
  box-shadow: 3px 4px 0 rgb(var(--rgb-blue) / 0.12), 0 6px 18px rgb(var(--rgb-blue) / 0.08);
  color: var(--color-text);
  overflow-wrap: anywhere;

  &::before {
    content: '';
    position: absolute;
    top: -5px;
    right: 24px;
    width: 35px;
    height: 9px;
    transform: rotate(7deg);
    background: rgb(var(--rgb-orange) / 0.32);
    pointer-events: none;
  }
}

.intro-player__rules {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding-left: 22px;
  font-size: var(--text-m);
  line-height: 1.45;

  li::marker {
    color: var(--color-blue-dark);
    font-weight: 750;
  }
}

.intro-player__rules-note {
  margin: 10px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.intro-player__rules-close {
  min-height: 48px;
  padding: 8px 16px;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-blue-action);
  color: var(--color-white);
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:focus-visible {
    outline: 3px solid var(--color-blue-dark);
    outline-offset: 2px;
  }
}
</style>
