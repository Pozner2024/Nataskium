<template>
  <NatRobot
    class="nat-master"
    :label="t('library.natMasterLabel')"
    view-box="-35 -46 585 585"
    follows-cursor
    :joy-duration-ms="JOY_DURATION_MS"
    @press="spinGear"
  >
    <template #defs>
      <radialGradient :id="ids.dome" cx=".35" cy=".2" r=".76">
        <stop stop-color="#FFF0D7" />
        <stop offset=".31" stop-color="var(--color-orange-light)" />
        <stop offset=".77" stop-color="var(--color-orange)" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </radialGradient>
      <linearGradient :id="ids.lip" x2=".1" y2="1">
        <stop stop-color="#FFF0D7" />
        <stop offset=".38" stop-color="var(--color-orange-light)" />
        <stop offset=".8" stop-color="var(--color-orange)" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </linearGradient>
      <linearGradient :id="ids.rib">
        <stop stop-color="var(--color-orange)" />
        <stop offset=".18" stop-color="#FFF0D7" />
        <stop offset=".44" stop-color="var(--color-orange-light)" />
        <stop offset=".9" stop-color="var(--color-orange)" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </linearGradient>
      <linearGradient :id="ids.steel" x1=".2" y1="0" x2=".95" y2=".38">
        <stop stop-color="var(--color-night-text)" />
        <stop offset=".22" stop-color="var(--color-white)" />
        <stop offset=".55" stop-color="#E6EAF4" />
        <stop offset=".85" stop-color="var(--color-night-text)" />
        <stop offset="1" stop-color="var(--color-text-muted)" />
      </linearGradient>
      <linearGradient :id="ids.chrome">
        <stop stop-color="var(--color-text-muted)" />
        <stop offset=".18" stop-color="#B9C3DA" />
        <stop offset=".4" stop-color="var(--color-white)" />
        <stop offset=".77" stop-color="var(--color-night-text)" />
        <stop offset="1" stop-color="var(--color-text-muted)" />
      </linearGradient>
      <radialGradient :id="ids.cobalt" cx=".26" cy=".16" r=".86">
        <stop stop-color="var(--color-white)" />
        <stop offset=".25" stop-color="var(--color-blue-light)" />
        <stop offset=".62" stop-color="var(--color-blue)" />
        <stop offset="1" stop-color="var(--color-blue-dark)" />
      </radialGradient>
      <linearGradient :id="ids.grip">
        <stop stop-color="var(--color-blue-dark)" />
        <stop offset=".25" stop-color="var(--color-blue-light)" />
        <stop offset=".53" stop-color="var(--color-blue)" />
        <stop offset=".87" stop-color="var(--color-blue-dark)" />
        <stop offset="1" stop-color="var(--color-text)" />
      </linearGradient>
      <path :id="ids.twinkle" d="M0 -22 Q3 -3 20 0 Q3 3 0 22 Q-3 3 -20 0 Q-3 -3 0 -22Z" />
      <polygon :id="ids.wheel" points="63.9,-23.3 66.5,-14.1 84.2,-11.8 84.2,11.8 66.5,14.1 63.9,23.3 60.0,31.9 72.1,45.0 56.9,63.2 41.9,53.6 34.0,58.9 25.5,63.0 26.3,80.8 3.0,84.9 -2.4,68.0 -11.8,67.0 -21.0,64.7 -31.8,78.8 -52.3,67.0 -45.5,50.5 -52.1,43.7 -57.7,36.0 -75.1,39.9 -83.1,17.7 -67.3,9.5 -68.0,0.0 -67.3,-9.5 -83.1,-17.7 -75.1,-39.9 -57.7,-36.0 -52.1,-43.7 -45.5,-50.5 -52.3,-67.0 -31.8,-78.8 -21.0,-64.7 -11.8,-67.0 -2.4,-68.0 3.0,-84.9 26.3,-80.8 25.5,-63.0 34.0,-58.9 41.9,-53.6 56.9,-63.2 72.1,-45.0 60.0,-31.9" stroke-linejoin="round" stroke-width="8" />
      <path :id="ids.key" d="M-17-35 L-16-148 Q-16-160-32-170 C-66-192-60-246-27-263 Q-21-266-21-259 L-21-219 L0-206 L23-219 V-259 Q23-265 29-262 C64-244 63-191 32-171 Q16-161 16-148 L17-35 Z" />
    </template>

    <template #front>
      <g transform="rotate(-7 250 180)">
        <rect x="244" y="-3" width="10" height="60" rx="4" :fill="fills.chrome" />
        <circle cx="249" cy="-2" r="17" :fill="fills.cobalt" />
        <ellipse cx="244" cy="-9" rx="6" ry="3" fill="var(--color-white)" opacity=".8" transform="rotate(-26 244 -9)" />
        <ellipse cx="249" cy="47" rx="22" ry="10" :fill="fills.chrome" />
        <path d="M101 188 C103 105 156 45 248 45 C344 45 398 101 400 182 Q274 145 101 188" :fill="fills.dome" />
        <path d="M122 156 Q139 86 202 70 Q160 105 153 148Z" fill="#FFF0D7" opacity=".5" />
        <path d="M309 68 Q350 94 362 157 L378 160 Q370 100 309 68" fill="var(--color-orange-dark)" opacity=".58" />
        <path d="M310 68 Q344 96 352 139" fill="none" stroke="var(--color-orange-light)" stroke-width="6" stroke-linecap="round" />
        <path d="M213 157 Q215 72 225 48 C228 38 266 38 270 47 Q283 77 283 155" :fill="fills.rib" />
        <path d="M224 136 Q225 88 234 53" fill="none" stroke="var(--color-white)" opacity=".58" stroke-width="5" stroke-linecap="round" />
        <path d="M105 168 Q244 125 397 164 L402 184 Q231 143 100 188Z" fill="var(--color-orange-dark)" opacity=".6" />
        <path d="M100 165 Q237 122 399 162 L400 178 Q236 141 98 181Z" :fill="fills.lip" />
        <path d="M85 187 Q245 128 412 180 Q433 190 420 201 Q413 207 388 204 Q262 184 125 209 Q70 215 85 187" fill="var(--color-orange-dark)" />
        <path d="M84 184 C153 149 337 145 411 177 Q432 189 413 196 Q392 200 358 195 Q248 178 113 203 Q68 208 84 184Z" :fill="fills.lip" />
        <path d="M102 184 Q228 141 388 173" stroke="#FFF0D7" stroke-width="4" opacity=".82" stroke-linecap="round" fill="none" />
      </g>

      <g transform="translate(95 377)">
        <g transform="translate(1 7)">
          <use :href="`#${ids.wheel}`" :transform="rotation" fill="var(--color-blue-dark)" stroke="var(--color-blue-dark)" />
        </g>
        <use :href="`#${ids.wheel}`" :transform="rotation" :fill="fills.cobalt" :stroke="fills.cobalt" />
        <circle r="49" fill="var(--color-blue-dark)" stroke="var(--color-blue-light)" stroke-width="3" />
        <circle cy="3" r="42" fill="var(--color-blue)" />
        <path d="M0-35 31-17 31 17 0 35 -31 17 -31-17Z" :fill="fills.steel" :stroke="fills.steel" stroke-width="6" stroke-linejoin="round" />
        <circle r="17" fill="var(--color-blue-dark)" />
        <circle cy="3" r="14" fill="var(--color-blue)" />
      </g>

      <g transform="translate(364 435) rotate(26)">
        <g class="nat-master__wrench">
          <use :href="`#${ids.key}`" x="4" y="4" fill="var(--color-text-muted)" />
          <use :href="`#${ids.key}`" :fill="fills.steel" stroke="var(--color-night-text)" stroke-width="1.6" />
          <path d="M-30-251 Q-60-208-26-180 M-9-155 V-103" fill="none" stroke="var(--color-white)" stroke-width="5" stroke-linecap="round" />
          <rect x="-24" y="-124" width="48" height="151" rx="23" :fill="fills.grip" />
          <rect x="-26" y="-128" width="52" height="18" rx="8" :fill="fills.grip" />
          <path d="M-14-96 V-28" stroke="var(--color-white)" opacity=".35" stroke-width="4" stroke-linecap="round" />
          <circle cy="4" r="11" :fill="fills.chrome" />
          <circle cy="4" r="6" fill="var(--color-white)" />
        </g>
      </g>
      <g transform="translate(58 222)">
        <use :href="`#${ids.twinkle}`" class="nat-master__spark" fill="var(--color-green-light)" />
      </g>
      <circle cx="33" cy="253" r="6" fill="var(--color-green)" />
      <g transform="translate(465 374) scale(.8)">
        <use :href="`#${ids.twinkle}`" class="nat-master__spark nat-master__spark--late" fill="var(--color-orange-light)" />
      </g>
    </template>
  </NatRobot>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useId } from 'vue'
import { useI18n } from '#imports'
import NatRobot from '../NatRobot.vue'
import { playGearSound } from '../lib/natSounds'
import { useFrameLoop } from '../lib/useFrameLoop'

const JOY_DURATION_MS = 1500
const IDLE_DEG_PER_SECOND = 15
const BOOST_DEG_PER_SECOND = 240
const FULL_TURN = 360

const { t } = useI18n()
const uid = useId()
const names = ['dome', 'lip', 'rib', 'steel', 'chrome', 'cobalt', 'grip', 'twinkle', 'wheel', 'key'] as const
const ids = Object.fromEntries(names.map((name) => [name, uid + '-' + name])) as Record<typeof names[number], string>
const fills = Object.fromEntries(names.map((name) => [name, 'url(#' + ids[name] + ')'])) as typeof ids

const rotation = shallowRef('rotate(0)')
let angle = 0
let boost = 0
let stopGearSound: ReturnType<typeof playGearSound>

const loop = useFrameLoop((dt) => {
  const speed = IDLE_DEG_PER_SECOND + BOOST_DEG_PER_SECOND * boost ** 2
  angle = (angle + speed * dt) % FULL_TURN
  boost = Math.max(0, boost - dt * 1000 / JOY_DURATION_MS)
  rotation.value = `rotate(${angle.toFixed(2)})`
})

function spinGear() {
  if (!loop.isReducedMotion()) boost = 1
  if (document.hidden) return
  stopGear()
  stopGearSound = playGearSound()
}

function stopGear(immediately = false) {
  stopGearSound?.(immediately)
  stopGearSound = undefined
}

function onDocumentVisibility() {
  if (document.hidden) stopGear(true)
}

onMounted(() => document.addEventListener('visibilitychange', onDocumentVisibility))
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onDocumentVisibility)
  stopGear(true)
})
</script>

<style scoped lang="scss">
.nat-master__wrench {
  transform-origin: 0 -212px;
  animation: nat-master-turn 4.8s ease-in-out infinite;
}

.nat-master__spark {
  transform-box: fill-box;
  transform-origin: center;
  animation: nat-master-shine 2.4s ease-in-out infinite;

  &--late {
    animation-delay: -1.25s;
  }
}

@keyframes nat-master-turn {
  0%, 32%, 100% { transform: rotate(0); }
  12% { transform: rotate(14deg); }
  19% { transform: rotate(11deg); }
  65% { transform: rotate(-4deg); }
}

@keyframes nat-master-shine {
  0%, 100% {
    transform: scale(0.62);
    opacity: 0.52;
  }

  50% {
    transform: scale(1.05);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nat-master__wrench,
  .nat-master__spark {
    animation: none;
  }
}
</style>
