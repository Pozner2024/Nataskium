<template>
  <div ref="root" class="sands-of-time-scene" aria-hidden="true">
    <div v-if="starting || ended" class="sands-of-time-scene__game-backdrop" />
    <canvas v-if="!ended" :key="attempt" ref="canvas" class="sands-of-time-scene__canvas" @webglcontextlost="onContextLost" />
    <div v-if="!ended" class="sands-of-time-scene__cover" :class="{ 'sands-of-time-scene__cover--away': playing }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../../types'
import { DURATION, HANDOFF_SECONDS, PARTING, smooth } from './timing'
import type { Tier } from './prepare'
import type { Framing, Plates } from './stage'
import clockTall from './clock-tall.webp'
import clockWide from './clock-wide.webp'
import endTall from './end-tall.webp'
import endWide from './end-wide.webp'
import sceneTall from './scene-tall.webp'
import sceneWide from './scene-wide.webp'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const starting = ref(false)
const playing = ref(false)
const ended = ref(false)
// Новый холст взамен того, чей контекст потерян
const attempt = ref(0)
// Песок ещё не рассчитан — ждём не дольше, затем задание начинается без интро
const LOAD_MS = 6000
const END_TOLERANCE_MS = 100

type Modules = { stage: typeof import('./stage'); conductor: typeof import('./conductor') }
type Sand = { modules: Modules; tier: Tier; routes: Promise<ArrayBuffer>[] }

type Ready = { isTall: boolean; conductor: ReturnType<Modules['conductor']['createConductor']>; element: HTMLCanvasElement }

const preparation = new AbortController()
let ready: Promise<Ready | null> | undefined
let sand: Promise<Sand> | undefined
let plates: { isTall: boolean; images: Promise<Plates> } | undefined
let settle: (() => void) | undefined
let stop: (() => void) | undefined
let timeout = 0
let webGL2Supported = false

function isReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Успешная проба нужна один раз. Временную недоступность проверяем снова при «Начать».
function hasWebGL2() {
  if (webGL2Supported) return true
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    if (!context) return false
    const supported = !context.isContextLost?.()
    context.getExtension('WEBGL_lose_context')?.loseContext()
    webGL2Supported = supported
    return supported
  } catch {
    return false
  }
}

async function loadSand(): Promise<Sand> {
  const [stage, conductor, { deviceTier, prepareRoutes }] = await Promise.all([import('./stage'), import('./conductor'), import('./prepare')])
  const tier = deviceTier()
  const routes = prepareRoutes(tier, preparation.signal)
  // Ошибку увидит тот, кто ждёт маршрут; до старта ждать некому
  routes.forEach((route) => route.catch(() => {}))
  return { modules: { stage, conductor }, tier, routes }
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

// Песок не зависит от пропорций экрана, поэтому поворот до старта меняет только снимки дюн
function loadPlates() {
  const { clientWidth, clientHeight } = root.value ?? document.documentElement
  const isTall = clientWidth < clientHeight
  if (plates?.isTall === isTall) return plates
  const urls = isTall ? [clockTall, sceneTall, endTall] : [clockWide, sceneWide, endWide]
  const images = Promise.all(urls.map(loadImage)).then(([clock, scene, end]) => ({ clock: clock!, scene: scene!, end: end! }))
  images.catch(() => {})
  plates = { isTall, images }
  return plates
}

function prepare(): Promise<Sand> {
  loadPlates()
  if (!sand) {
    sand = loadSand()
    sand.catch(() => {})
  }
  return sand
}

function handoff() {
  settle?.()
  settle = undefined
}

function finish() {
  if (ended.value) return
  ended.value = true
  preparation.abort()
  ready = undefined
  sand = undefined
  plates = undefined
  clearTimeout(timeout)
  if (canvas.value) delete canvas.value.dataset.sandsEnd
  stop?.()
  stop = undefined
  if (playing.value) sound?.stop()
  handoff()
  emit('clean')
}

function reveal(element: HTMLElement, seconds: number) {
  if (seconds >= HANDOFF_SECONDS) handoff()
  if (seconds >= PARTING.from) element.style.opacity = String(1 - smooth(PARTING.from, DURATION, seconds))
}

// Вся сцена готовится под обложкой. null — видеокарта не подошла
async function build(): Promise<Ready | null> {
  const buildAttempt = attempt.value
  const { modules, tier, routes } = await prepare()
  if (ended.value || attempt.value !== buildAttempt) return null
  const { isTall, images } = loadPlates()
  const [first, shots] = await Promise.all([routes[0]!, images, nextTick()])
  const element = canvas.value
  if (ended.value || attempt.value !== buildAttempt || !element) return null
  const framing: Framing = isTall ? modules.stage.PORTRAIT : modules.stage.LANDSCAPE
  const stage = modules.stage.createStage(element, shots, framing, tier)
  if (!stage) return null
  const conductor = modules.conductor.createConductor(element, stage, tier)
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(conductor.resize)
  stop = () => {
    conductor.stop()
    observer?.disconnect()
    stage.dispose()
  }
  observer?.observe(element)
  stage.setRoute(0, first)
  routes.slice(1).forEach((route, i) => void addRoute(stage, i + 1, route))
  conductor.rehearse()
  return { isTall, conductor, element }
}

function rebuild() {
  stop?.()
  stop = undefined
  attempt.value++
  ready = undefined
}

// Телефон забрал видеокарту, пока открыт стартовый экран: обложка остаётся, play() подготовит сцену заново
function onContextLost({ target }: Event) {
  if (target !== canvas.value) return
  if (starting.value) return finish()
  rebuild()
}

function run({ conductor, element }: Ready) {
  playing.value = true
  sound?.playIntro?.()
  clearTimeout(timeout)
  timeout = window.setTimeout(finish, DURATION * 1000 + END_TOLERANCE_MS)
  const started = conductor.run(DURATION, (seconds) => reveal(element, seconds), finish)
  element.dataset.sandsEnd = String(started + DURATION * 1000)
}

async function addRoute(stage: { setRoute: (index: number, data: ArrayBuffer) => void }, index: number, route: Promise<ArrayBuffer>) {
  try {
    stage.setRoute(index, await route)
  } catch {
    // Расчёт отменён или не удался — остаётся прежняя постройка
  }
}

async function begin() {
  try {
    ready ??= build()
    let scene = await ready
    if (ended.value) return
    // Телефон повернули на стартовом экране: снимки дюн нужны другие
    if (scene && scene.isTall !== loadPlates().isTall) {
      rebuild()
      ready = build()
      scene = await ready
      if (ended.value) return
    }
    if (!scene || document.hidden) return finish()
    run(scene)
  } catch {
    finish()
  }
}

function play() {
  if (ended.value || starting.value) return
  if (document.hidden || isReducedMotion() || !hasWebGL2()) return finish()
  return new Promise<void>((resolve) => {
    settle = resolve
    starting.value = true
    timeout = window.setTimeout(finish, LOAD_MS)
    void begin()
  })
}

function skipIfHidden() {
  if (document.hidden && starting.value) finish()
}

watch(() => active, (ready) => {
  if (ready && !starting.value) finish()
}, { immediate: true })
onMounted(() => {
  document.addEventListener('visibilitychange', skipIfHidden)
  if (ended.value || isReducedMotion() || !hasWebGL2()) return
  ready = build()
  // Ошибку увидит begin
  ready.catch(() => {})
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  finish()
})
defineExpose({ play, skip: finish })
</script>

<style scoped lang="scss">
.sands-of-time-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #031329;

  &__cover,
  &__canvas,
  &__game-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Последний кадр интро и фон игры — один снимок с одинаковой обрезкой: горизонт не прыгает
  &__game-backdrop {
    background: #031329 url('./end-wide.webp') center / cover no-repeat;

    @container (max-aspect-ratio: 1) {
      background-image: url('./end-tall.webp');
    }
  }

  &__cover {
    background: #031329 url('./poster-wide.webp') center / cover no-repeat;
    transition: opacity 0.35s ease;

    @container (max-aspect-ratio: 1) {
      background-image: url('./poster-tall.webp');
    }

    &--away {
      opacity: 0;
    }
  }

  &__game-backdrop::after {
    position: absolute;
    inset: var(--sands-bar, 0px) 0 0;
    background: radial-gradient(ellipse 42% 38% at 50% 43%, rgb(3 19 41 / 0.58) 30%, transparent);
    content: '';
  }
}
</style>
