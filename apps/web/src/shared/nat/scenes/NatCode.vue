<template>
  <button
    ref="root"
    class="nat-code"
    :class="{ 'nat-code--running': isRunning }"
    type="button"
    :aria-label="ariaLabel"
    @click="onPress"
  >
    <svg class="nat-code__svg" viewBox="-12 -8 536 455" aria-hidden="true">
      <defs>
        <filter :id="ids.lift" x="-50%" y="-65%" width="200%" height="230%">
          <feDropShadow dx="0" dy="11" stdDeviation="12" flood-color="#284678" flood-opacity=".22" />
        </filter>
        <radialGradient :id="ids.orange" cx=".28" cy=".2" r=".85">
          <stop stop-color="#FFF1A3" />
          <stop offset=".37" stop-color="#FFB236" />
          <stop offset=".76" stop-color="#EE8527" />
          <stop offset="1" stop-color="#C45914" />
        </radialGradient>
        <linearGradient :id="ids.fade" x1="0" x2="0" y1="0" y2="1">
          <stop stop-color="white" stop-opacity="0" />
          <stop offset=".12" stop-color="white" stop-opacity=".84" />
          <stop offset=".75" stop-color="white" />
          <stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
        <clipPath :id="ids.window">
          <rect x="13" y="21" width="487" height="403" />
        </clipPath>
        <mask :id="ids.fading">
          <rect x="17" y="21" width="487" height="403" :fill="paint.fade" />
        </mask>
      </defs>

      <g :clip-path="paint.window">
        <g :mask="paint.fading">
          <g class="nat-code__rain" :class="{ 'nat-code__rain--pulse': isPulsing }" font-family="ui-monospace,Menlo,monospace" font-size="18" font-weight="650">
            <g v-for="stream in STREAMS" :key="stream.x" :transform="stream.position">
              <g class="nat-code__stream" :class="{ 'nat-code__stream--near': stream.isNear }" :style="stream.timing">
                <g v-for="track in TRACK_POSITIONS" :key="track" :transform="track">
                  <text
                    v-for="digit in stream.digits"
                    :key="digit.y"
                    class="nat-code__digit"
                    x="0"
                    :y="digit.y"
                    :fill="digit.color"
                    :opacity="digit.opacity"
                    :style="digit.timing"
                  >{{ digit.value }}</text>
                </g>
              </g>
            </g>
          </g>
        </g>
        <g opacity=".7" fill="#93B0F9">
          <circle cx="92" cy="99" r="2" />
          <circle cx="419" cy="119" r="2" />
          <circle cx="400" cy="354" r="2" />
        </g>
      </g>

      <g ref="figureSpace" class="nat-code__figure" transform="translate(59 20) scale(.77)">
        <NatFigure ref="figure" :gaze="gaze" :body-filter="paint.lift">
          <template #back>
            <ellipse cx="255" cy="397" rx="108" ry="19" fill="#4573F4" opacity=".10" />
            <ellipse cx="254" cy="143" rx="19" ry="6" fill="#93B0F9" />
            <path d="M253 139l-5-42" stroke="#C9D8F7" stroke-width="6" stroke-linecap="round" />
            <circle cx="247" cy="92" r="17" :fill="paint.orange" stroke="#EEB05E" stroke-width="2" />
            <circle cx="242" cy="87" r="4" fill="#FFF1C7" opacity=".8" />
          </template>
        </NatFigure>
      </g>
    </svg>
  </button>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import NatFigure from '../NatFigure.vue'
import { useNatGaze } from '../lib/gaze'
import { playCodePulseSound } from '../lib/natSounds'

const props = withDefaults(defineProps<{ ariaLabel?: string; followsCursor?: boolean }>(), {
  ariaLabel: 'Нат-информатик. Нажмите, чтобы по дорожкам кода пробежала светлая волна',
})

const SMILE_MS = 1000
const WAVE_MS = 800
const WAVE_ROW_DELAY_MS = 36
const WAVE_COLUMN_DELAY_MS = 9
const FIRST_STREAM_X = 4
const STREAM_SPACING_X = 21
const ROW_SPACING_Y = 18
const MAX_PHASE_MS = 3700
const PHASE_STEP_MS = 910
const STREAM_SPEEDS_S = [2, 3, 4] as const
const STREAM_COLORS = ['#7297F6', '#93B0F9', '#4573F4', '#2549C5'] as const
const TRACK_POSITIONS = ['translate(0 0)', 'translate(0 315)'] as const

// Двоичные дорожки и фазы из прозрачного макета Ната для информатики.
const TRACKS = [
  '01110', '01110100', '000001', '100010100', '1000101',
  '11111', '01110100', '001001', '000001100', '1000101',
  '11011', '01110001', '011101', '000001000', '1000101',
  '10001', '11111001', '011101', '001001000', '0000011',
  '10001', '11011011', '011100', '011101000', '0000010',
] as const

const STREAMS = TRACKS.map((bits, index) => {
  const x = FIRST_STREAM_X + index * STREAM_SPACING_X
  const speed = STREAM_SPEEDS_S[index % STREAM_SPEEDS_S.length]
  return {
    x,
    position: `translate(${x} 0)`,
    isNear: index % STREAM_SPEEDS_S.length === 0,
    timing: {
      '--rain-speed': `${speed}s`,
      '--rain-phase': `-${(PHASE_STEP_MS * index) % MAX_PHASE_MS}ms`,
    },
    digits: [...bits].map((value, row) => ({
      value,
      y: row * ROW_SPACING_Y,
      color: row === bits.length - 1 ? '#345DE0' : STREAM_COLORS[index % STREAM_COLORS.length],
      opacity: (0.1 + 0.78 * (row + 1) / bits.length).toFixed(2),
      timing: { '--wave-delay': `${row * WAVE_ROW_DELAY_MS + index * WAVE_COLUMN_DELAY_MS}ms` },
    })),
  }
})

const uid = useId()
const ids = {
  lift: `${uid}-lift`,
  orange: `${uid}-orange`,
  fade: `${uid}-fade`,
  window: `${uid}-window`,
  fading: `${uid}-fading`,
}
const paint = {
  lift: `url(#${ids.lift})`,
  orange: `url(#${ids.orange})`,
  fade: `url(#${ids.fade})`,
  window: `url(#${ids.window})`,
  fading: `url(#${ids.fading})`,
}

const root = ref<HTMLButtonElement | null>(null)
const figureSpace = ref<SVGGElement | null>(null)
const figure = ref<InstanceType<typeof NatFigure> | null>(null)
const isOnscreen = ref(false)
const isHidden = ref(false)
const isReduced = ref(false)
const isPulsing = ref(false)
const isPaused = computed(() => !isOnscreen.value || isHidden.value)
const isRunning = computed(() => !isPaused.value && !isReduced.value)
const gaze = useNatGaze(figureSpace, isPaused, props.followsCursor)
let waveTimer: ReturnType<typeof setTimeout> | undefined
let observer: IntersectionObserver | undefined
let media: MediaQueryList | undefined
let isMounted = false
let stopSound: (() => void) | undefined

function stopWave() {
  clearTimeout(waveTimer)
  waveTimer = undefined
  isPulsing.value = false
}

function syncDocument() {
  isHidden.value = document.hidden
}

function syncMotion() {
  isReduced.value = media?.matches ?? false
}

function onPress() {
  if (document.hidden) return
  stopPulseSound()
  stopSound = playCodePulseSound() ?? undefined
  figure.value?.rejoice(SMILE_MS)
  if (!isRunning.value || isPulsing.value) return
  isPulsing.value = true
  waveTimer = setTimeout(stopWave, WAVE_MS)
}

function stopPulseSound() {
  stopSound?.()
  stopSound = undefined
}

watch(isRunning, (running) => {
  if (!running) stopWave()
}, { flush: 'sync' })

watch([isOnscreen, isHidden], ([onscreen, hidden]) => {
  if (!onscreen || hidden) {
    stopPulseSound()
    figure.value?.calm()
  }
}, { flush: 'sync' })

onMounted(() => {
  isMounted = true
  media = window.matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener?.('change', syncMotion)
  document.addEventListener('visibilitychange', syncDocument)
  syncDocument()
  syncMotion()
  if (root.value && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(([entry]) => {
      if (isMounted && entry) isOnscreen.value = entry.isIntersecting
    })
    observer.observe(root.value)
  } else {
    isOnscreen.value = true
  }
})

onUnmounted(() => {
  isMounted = false
  observer?.disconnect()
  document.removeEventListener('visibilitychange', syncDocument)
  media?.removeEventListener?.('change', syncMotion)
  stopPulseSound()
  stopWave()
})
</script>

<style scoped lang="scss">
.nat-code {
  display: block;
  width: min(100%, calc(var(--nat-unit, 1px) * 536));
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid var(--focus-color);
    outline-offset: 8px;
    border-radius: 24px;
  }

  &__svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  &__stream {
    opacity: .78;
    animation: nat-code-fall var(--rain-speed) linear var(--rain-phase) infinite paused;
  }

  &__stream--near {
    opacity: 1;
  }

  &--running &__stream {
    animation-play-state: running;
  }

  &__rain--pulse &__digit {
    animation: nat-code-wave .28s var(--wave-delay) ease-in-out both;
    paint-order: stroke;
  }

  :deep(.nat-figure--happy .nat-figure__face) {
    animation: none;
  }
}

@keyframes nat-code-fall {
  from { transform: translateY(-235px); }
  to { transform: translateY(80px); }
}

@keyframes nat-code-wave {
  0%, 100% { stroke: var(--color-blue); stroke-width: 0; }
  35%, 60% { fill: var(--color-white); opacity: 1; stroke: var(--color-blue-dark); stroke-width: 2.5px; }
}

@media (prefers-reduced-motion: reduce) {
  .nat-code--running .nat-code__stream {
    animation-play-state: paused;
  }

  .nat-code .nat-code__rain--pulse .nat-code__digit,
  .nat-code :deep(.nat-figure__eye) {
    animation: none !important;
  }
}
</style>
