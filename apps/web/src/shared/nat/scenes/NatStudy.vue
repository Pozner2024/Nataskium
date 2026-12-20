<template>
  <NatRobot
    class="nat-study"
    :label="t('library.natStudyLabel')"
    view-box="-170 40 850 435"
    @press="onPress"
  >
    <template #defs>
      <radialGradient :id="ids.antBall" cx="35%" cy="28%" r="75%">
        <stop offset="0" stop-color="#93B0F9" />
        <stop offset=".45" stop-color="#4573F4" />
        <stop offset="1" stop-color="#2549C5" />
      </radialGradient>
      <radialGradient :id="ids.antHalo">
        <stop offset="0" stop-color="#4573F4" stop-opacity=".8" />
        <stop offset="1" stop-color="#4573F4" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="ids.antBase" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF" />
        <stop offset="1" stop-color="#D2E0FA" />
      </linearGradient>

      <linearGradient :id="ids.capTop" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#4573F4" />
        <stop offset=".6" stop-color="#2549C5" />
        <stop offset="1" stop-color="#1A2140" />
      </linearGradient>
      <linearGradient :id="ids.capBase" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2549C5" />
        <stop offset="1" stop-color="#1A2140" />
      </linearGradient>
      <linearGradient :id="ids.tassel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#EEB05E" />
        <stop offset="1" stop-color="#E98D34" />
      </linearGradient>

      <linearGradient :id="ids.glassesBridge" gradientUnits="userSpaceOnUse" x1="286" y1="274" x2="304" y2="274">
        <stop offset="0" stop-color="#93B0F9" />
        <stop offset="1" stop-color="#EEB05E" />
      </linearGradient>
      <linearGradient :id="ids.glassesLeft" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#93B0F9" />
        <stop offset=".55" stop-color="#4573F4" />
        <stop offset="1" stop-color="#2549C5" />
      </linearGradient>
      <linearGradient :id="ids.glassesRight" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#EEB05E" />
        <stop offset=".55" stop-color="#E98D34" />
        <stop offset="1" stop-color="#C67127" />
      </linearGradient>
      <radialGradient :id="ids.glassesLeftGlow" cx="45%" cy="45%" r="65%">
        <stop offset="0" stop-color="#4573F4" stop-opacity=".14" />
        <stop offset="1" stop-color="#4573F4" stop-opacity=".34" />
      </radialGradient>
      <radialGradient :id="ids.glassesRightGlow" cx="55%" cy="45%" r="65%">
        <stop offset="0" stop-color="#E98D34" stop-opacity=".14" />
        <stop offset="1" stop-color="#E98D34" stop-opacity=".34" />
      </radialGradient>

      <linearGradient :id="ids.cardSurface" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF" />
        <stop offset=".75" stop-color="#FAFCFF" />
        <stop offset="1" stop-color="#E6EEFD" />
      </linearGradient>

      <linearGradient :id="ids.bookBlueTop" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#93B0F9" />
        <stop offset=".35" stop-color="#4573F4" />
        <stop offset="1" stop-color="#2549C5" />
      </linearGradient>
      <linearGradient :id="ids.bookBlueSpine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4573F4" />
        <stop offset="1" stop-color="#2549C5" />
      </linearGradient>
      <linearGradient :id="ids.bookOrangeTop" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#EEB05E" />
        <stop offset=".45" stop-color="#E98D34" />
        <stop offset="1" stop-color="#C67127" />
      </linearGradient>
      <linearGradient :id="ids.bookOrangeSpine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#E98D34" />
        <stop offset="1" stop-color="#C67127" />
      </linearGradient>

      <linearGradient :id="ids.openBookLeft" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#4573F4" />
        <stop offset="1" stop-color="#2549C5" />
      </linearGradient>
      <linearGradient :id="ids.openBookRight" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#EEB05E" />
        <stop offset=".5" stop-color="#E98D34" />
        <stop offset="1" stop-color="#C67127" />
      </linearGradient>
      <linearGradient :id="ids.openBookPagesL" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF" />
        <stop offset="1" stop-color="#DDE7FA" />
      </linearGradient>
      <linearGradient :id="ids.openBookPagesR" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF" />
        <stop offset="1" stop-color="#F9E8CC" />
      </linearGradient>

      <filter :id="ids.cardShadow" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#4573F4" flood-opacity=".14" />
      </filter>
      <filter :id="ids.softGlow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="4.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </template>

    <template #scene>
      <!-- Пунктирная орбита вокруг Ната -->
      <ellipse
        class="nat-study__orbit-ring"
        :cx="ORBIT_CENTER.x"
        :cy="ORBIT_CENTER.y"
        :rx="ORBIT_RX"
        :ry="ORBIT_RY"
      />

      <!-- 1. Карточка с зелёной галочкой (верхний левый) -->
      <g :transform="itemTransforms.checkmark">
        <g :filter="`url(#${ids.cardShadow})`">
          <rect
            x="-44"
            y="-44"
            width="88"
            height="88"
            rx="22"
            :fill="`url(#${ids.cardSurface})`"
            stroke="#93B0F9"
            stroke-width="3"
          />
          <path
            d="M-22 2 L-6 18 L24 -16"
            fill="none"
            stroke="#5BA339"
            stroke-width="9"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </g>
      </g>

      <!-- 2. Стопка из двух горизонтальных книг (нижний левый) -->
      <g :transform="itemTransforms.books">
        <g :filter="`url(#${ids.cardShadow})`">
          <!-- Нижняя оранжевая книга -->
          <g transform="translate(0 20)">
            <path d="M-2 10 L54 -8 L54 14 L-2 32 Z" fill="#F4F7FC" />
            <path d="M2 16 L51 0 M2 22 L51 6" stroke="#C7D3E8" stroke-width="1.6" stroke-linecap="round" />
            <path d="M-56 16 L-4 34 Q0 35 4 34 L56 16 L56 22 L4 40 Q0 41 -4 40 L-56 22 Z" fill="#C67127" />
            <path d="M-58 -4 L-4 -20 L58 -4 L2 14 Z" :fill="`url(#${ids.bookOrangeTop})`" />
            <path d="M-58 -4 Q-65 9 -56 22 L-2 40 Q-8 27 -2 14 Z" :fill="`url(#${ids.bookOrangeSpine})`" />
            <path d="M-56 3 L-5 20" stroke="#EEB05E" stroke-width="1.8" stroke-linecap="round" opacity=".7" />
          </g>
          <!-- Верхняя синяя книга -->
          <g transform="translate(2 -14)">
            <ellipse cx="-2" cy="30" rx="46" ry="9" fill="#C67127" opacity=".22" />
            <path d="M-2 10 L54 -8 L54 13 L-2 31 Z" fill="#F4F7FC" />
            <path d="M2 16 L51 0 M2 22 L51 6" stroke="#C7D3E8" stroke-width="1.6" stroke-linecap="round" />
            <path d="M-56 15 L-4 33 Q0 34 4 33 L56 15 L56 20 L4 38 Q0 39 -4 38 L-56 20 Z" fill="#2549C5" />
            <path d="M-58 -4 L-4 -21 L58 -4 L2 14 Z" :fill="`url(#${ids.bookBlueTop})`" />
            <path d="M-58 -4 Q-65 8 -56 20 L-2 38 Q-8 26 -2 14 Z" :fill="`url(#${ids.bookBlueSpine})`" />
            <path d="M-55 2 L-5 19" stroke="#93B0F9" stroke-width="1.8" stroke-linecap="round" opacity=".7" />
          </g>
        </g>
      </g>

      <!-- 3. Карточка со столбчатым графиком (верхний правый) -->
      <g :transform="itemTransforms.chart">
        <g :filter="`url(#${ids.cardShadow})`">
          <rect
            x="-44"
            y="-44"
            width="88"
            height="88"
            rx="22"
            :fill="`url(#${ids.cardSurface})`"
            stroke="#93B0F9"
            stroke-width="3"
          />
          <rect x="-27" y="4" width="11" height="18" rx="4" fill="#E98D34" />
          <rect x="-12" y="-8" width="11" height="30" rx="4" fill="#4573F4" />
          <rect x="3" y="-12" width="11" height="34" rx="4" fill="#E98D34" />
          <rect x="18" y="-24" width="11" height="46" rx="4" fill="#5BA339" />
        </g>
      </g>

      <!-- 4. Карточка чек-листа (нижний правый) -->
      <g :transform="itemTransforms.checklist">
        <g transform="rotate(7)" :filter="`url(#${ids.cardShadow})`">
          <rect
            x="-52"
            y="-44"
            width="104"
            height="88"
            rx="22"
            :fill="`url(#${ids.cardSurface})`"
            stroke="#93B0F9"
            stroke-width="3"
          />
          <!-- Первая строка -->
          <rect x="-36" y="-26" width="22" height="22" rx="6" fill="#5BA339" />
          <path
            d="M-30 -15 L-26 -11 L-19 -19"
            fill="none"
            stroke="#FFFFFF"
            stroke-width="3.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <rect x="-6" y="-23" width="40" height="7" rx="3.5" fill="#93B0F9" opacity=".6" />
          <rect x="-6" y="-11" width="26" height="6" rx="3" fill="#93B0F9" opacity=".4" />
          <!-- Вторая строка -->
          <rect x="-36" y="6" width="22" height="22" rx="6" fill="#5BA339" />
          <path
            d="M-30 17 L-26 21 L-19 13"
            fill="none"
            stroke="#FFFFFF"
            stroke-width="3.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <rect x="-6" y="9" width="40" height="7" rx="3.5" fill="#93B0F9" opacity=".6" />
          <rect x="-6" y="21" width="28" height="6" rx="3" fill="#93B0F9" opacity=".4" />
        </g>
      </g>
    </template>

    <template #back>
      <!-- Антенна-пружинка с синим шариком на физике spring.ts -->
      <g :transform="antennaView.transform">
        <ellipse :cx="ANTENNA_BASE.x" :cy="ANTENNA_BASE.y + 4" rx="18" ry="8" :fill="`url(#${ids.antBase})`" />
        <path class="nat-study__spring" :d="antennaView.springPath" />
        <NatAntennaBall
          :cx="ANTENNA_BASE.x"
          :cy="antennaView.ballY"
          :radius="ANTENNA_BALL_RADIUS"
          :flash="antennaView.flash"
          :ball-id="ids.antBall"
          :halo-id="ids.antHalo"
        />
      </g>
    </template>

    <template #glasses>
      <!-- Неоновые очки: левая линза синяя, правая оранжевая -->
      <g class="nat-study__glasses" :filter="`url(#${ids.softGlow})`">
        <!-- Левая линза и дужка -->
        <rect
          x="218"
          y="246"
          width="68"
          height="58"
          rx="18"
          :fill="`url(#${ids.glassesLeftGlow})`"
          :stroke="`url(#${ids.glassesLeft})`"
          stroke-width="6.5"
        />
        <path
          d="M218 269 L200 264"
          fill="none"
          stroke="#4573F4"
          stroke-width="6.5"
          stroke-linecap="round"
        />
        <ellipse cx="242" cy="260" rx="14" ry="4" fill="#FFFFFF" opacity=".32" />

        <!-- Правая линза и дужка -->
        <rect
          x="304"
          y="246"
          width="68"
          height="58"
          rx="18"
          :fill="`url(#${ids.glassesRightGlow})`"
          :stroke="`url(#${ids.glassesRight})`"
          stroke-width="6.5"
        />
        <path
          d="M372 269 L390 264"
          fill="none"
          stroke="#E98D34"
          stroke-width="6.5"
          stroke-linecap="round"
        />
        <ellipse cx="328" cy="260" rx="14" ry="4" fill="#FFFFFF" opacity=".32" />

        <!-- Переносица -->
        <path
          d="M286 271 Q295 262 304 271"
          fill="none"
          :stroke="`url(#${ids.glassesBridge})`"
          stroke-width="6"
          stroke-linecap="round"
        />
      </g>
    </template>

    <template #front>
      <!-- Наклонённая шапочка выпускника справа на голове -->
      <g transform="translate(332 152) rotate(24)">
        <path d="M-48 8 Q0 -12 48 8 L42 42 Q0 24 -42 42 Z" :fill="`url(#${ids.capBase})`" />
        <path d="M0 -32 L86 -2 L0 28 L-86 -2 Z" :fill="`url(#${ids.capTop})`" />
        <path d="M-86 -2 L0 28 L86 -2" fill="none" stroke="#93B0F9" stroke-opacity=".75" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M-86 -2 L0 -32 L86 -2" fill="none" stroke="#93B0F9" stroke-opacity=".45" stroke-width="1.6" />
        <!-- Пуговка и шнурок к правому углу -->
        <path d="M0 -3 L62 -2" stroke="#E98D34" stroke-width="4" stroke-linecap="round" />
        <circle cx="0" cy="-3" r="6" fill="#EEB05E" stroke="#C67127" stroke-width="1.4" />
        <!-- Кисточка свисает вертикально вниз, компенсируя наклон шапочки -->
        <g transform="translate(62 -2) rotate(-24)">
          <g class="nat-study__tassel">
            <path d="M0 0 L0 44" stroke="#E98D34" stroke-width="4" stroke-linecap="round" />
            <ellipse cx="0" cy="44" rx="5.5" ry="4" fill="#E98D34" />
            <path d="M-6 46 L6 46 L11 72 Q0 76 -11 72 Z" :fill="`url(#${ids.tassel})`" />
            <path d="M-4 50 L-6 72 M0 50 L0 73 M4 50 L6 72" stroke="#C67127" stroke-width="1.6" stroke-linecap="round" />
          </g>
        </g>
      </g>

      <!-- Объёмная открытая сине-оранжевая книга спереди -->
      <g transform="translate(255 396) scale(1.07)">
        <g class="nat-study__book">
          <!-- Верхние белые страницы -->
          <path
            d="M0 10 Q-44 -14 -88 -26 L-96 -14 Q-48 -2 0 22 Q48 -2 96 -14 L88 -26 Q44 -14 0 10 Z"
            fill="#FFFFFF"
            stroke="#DCE5F7"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <path d="M-88 -19 Q-45 -8 0 15" fill="none" stroke="#D2DEF4" stroke-width="1.6" />
          <path d="M88 -19 Q45 -8 0 15" fill="none" stroke="#F0DFC0" stroke-width="1.6" />
          <!-- Левая стопка страниц -->
          <path
            d="M0 22 Q-48 -2 -96 -14 L-90 -2 Q-46 8 0 32 Z"
            :fill="`url(#${ids.openBookPagesL})`"
          />
          <!-- Правая стопка страниц -->
          <path
            d="M0 22 Q48 -2 96 -14 L90 -2 Q46 8 0 32 Z"
            :fill="`url(#${ids.openBookPagesR})`"
          />
          <!-- Левая синяя обложка -->
          <path
            d="M0 32 Q-46 8 -96 -6 L-82 44 Q-40 54 0 68 Z"
            :fill="`url(#${ids.openBookLeft})`"
          />
          <!-- Правая оранжевая обложка -->
          <path
            d="M0 32 Q46 8 96 -6 L82 44 Q40 54 0 68 Z"
            :fill="`url(#${ids.openBookRight})`"
          />
          <!-- Линия сгиба по центру -->
          <path d="M0 10 L0 68" stroke="#1A2140" stroke-opacity=".2" stroke-width="2" />
          <!-- Полоски текста на обложках -->
          <path d="M-66 19 L-24 31 M-60 33 L-28 42" stroke="#93B0F9" stroke-width="4" stroke-linecap="round" opacity=".9" />
          <path d="M24 31 L66 19 M28 42 L60 33" stroke="#FFF1D6" stroke-width="4" stroke-linecap="round" opacity=".9" />
        </g>
      </g>
    </template>
  </NatRobot>
</template>

<script setup lang="ts">
import { shallowRef, useId } from 'vue'
import { useI18n } from '#imports'
import NatRobot from '../NatRobot.vue'
import NatAntennaBall from '../parts/NatAntennaBall.vue'
import { playStudyOrbitSound, STUDY_ORBIT_DURATION_S } from '../lib/natSounds'
import {
  createSpring,
  idleSway,
  kickSpring,
  MAX_SPRING_DT_S,
  RAD_TO_DEG,
  stepSpring,
  zigzag,
} from '../lib/spring'
import { useFrameLoop } from '../lib/useFrameLoop'

const { t } = useI18n()

const FULL_TURN_RAD = Math.PI * 2
const ORBIT_CENTER = { x: 255, y: 268 }
const ORBIT_RX = 288
const ORBIT_RY = 138

const ANTENNA_BASE = { x: 252, y: 150 }
const ANTENNA_SPRING_HEIGHT = 60
const ANTENNA_BALL_OFFSET = 16
const ANTENNA_BALL_RADIUS = 17
const ANTENNA_LOOPS = 4
const ANTENNA_AMPLITUDE = 11
const ANTENNA_SWAY_PHASE = 0.4
const ANTENNA_SWAY_AMP = 0.08
const ANTENNA_KICK_PUSH = 5.5
const ANTENNA_KICK_SQUASH = 3.4

type OrbitItemKey = 'checkmark' | 'books' | 'chart' | 'checklist'

interface OrbitItemConfig {
  key: OrbitItemKey
  baseAngle: number
  floatAmp: number
  floatRate: number
  floatPhase: number
}

const ORBIT_ITEMS: OrbitItemConfig[] = [
  { key: 'checkmark', baseAngle: -2.48, floatAmp: 6.5, floatRate: 1.45, floatPhase: 0.2 },
  { key: 'books', baseAngle: 2.38, floatAmp: 6, floatRate: 1.35, floatPhase: 2.4 },
  { key: 'chart', baseAngle: -0.66, floatAmp: 7, floatRate: 1.3, floatPhase: 4.1 },
  { key: 'checklist', baseAngle: 0.68, floatAmp: 6, floatRate: 1.55, floatPhase: 5.3 },
]

const uid = useId()
const ids = {
  antBall: `${uid}-ant-ball`,
  antHalo: `${uid}-ant-halo`,
  antBase: `${uid}-ant-base`,
  capTop: `${uid}-cap-top`,
  capBase: `${uid}-cap-base`,
  tassel: `${uid}-tassel`,
  glassesBridge: `${uid}-glasses-bridge`,
  glassesLeft: `${uid}-glasses-left`,
  glassesRight: `${uid}-glasses-right`,
  glassesLeftGlow: `${uid}-glasses-left-glow`,
  glassesRightGlow: `${uid}-glasses-right-glow`,
  cardSurface: `${uid}-card-surface`,
  bookBlueTop: `${uid}-book-blue-top`,
  bookBlueSpine: `${uid}-book-blue-spine`,
  bookOrangeTop: `${uid}-book-orange-top`,
  bookOrangeSpine: `${uid}-book-orange-spine`,
  openBookLeft: `${uid}-open-book-left`,
  openBookRight: `${uid}-open-book-right`,
  openBookPagesL: `${uid}-open-book-pages-l`,
  openBookPagesR: `${uid}-open-book-pages-r`,
  cardShadow: `${uid}-card-shadow`,
  softGlow: `${uid}-soft-glow`,
}

const antennaSpring = createSpring()
let elapsedTime = 0
let orbitAngle = 0
let orbitTargetAngle = 0
let orbitProgress = 1
let nextDirection: 1 | -1 = 1

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function buildAntennaView() {
  const height = ANTENNA_SPRING_HEIGHT * antennaSpring.stretch
  const topY = ANTENNA_BASE.y - height
  const deg = (antennaSpring.angle * RAD_TO_DEG).toFixed(2)
  return {
    transform: `rotate(${deg} ${ANTENNA_BASE.x} ${ANTENNA_BASE.y})`,
    springPath: zigzag(ANTENNA_BASE.x, ANTENNA_BASE.y, topY, ANTENNA_LOOPS, ANTENNA_AMPLITUDE),
    ballY: topY - ANTENNA_BALL_OFFSET,
    flash: antennaSpring.flash,
  }
}

function buildItemTransforms(time: number, angleOffset: number): Record<OrbitItemKey, string> {
  const result = {} as Record<OrbitItemKey, string>
  for (const item of ORBIT_ITEMS) {
    const theta = item.baseAngle + angleOffset
    const x = ORBIT_CENTER.x + Math.cos(theta) * ORBIT_RX
    const bob = Math.sin(time * item.floatRate + item.floatPhase) * item.floatAmp
    const y = ORBIT_CENTER.y + Math.sin(theta) * ORBIT_RY + bob
    result[item.key] = `translate(${x.toFixed(1)} ${y.toFixed(1)})`
  }
  return result
}

const antennaView = shallowRef(buildAntennaView())
const itemTransforms = shallowRef(buildItemTransforms(0, 0))

const loop = useFrameLoop((rawDt) => {
  const dt = Math.min(Math.max(rawDt, 0), MAX_SPRING_DT_S)
  elapsedTime += dt

  stepSpring(antennaSpring, dt, idleSway(elapsedTime, ANTENNA_SWAY_PHASE, ANTENNA_SWAY_AMP))
  antennaView.value = buildAntennaView()

  if (orbitProgress < 1) {
    orbitProgress = Math.min(1, orbitProgress + dt / STUDY_ORBIT_DURATION_S)
    orbitAngle = orbitTargetAngle * easeInOutCubic(orbitProgress)
    if (orbitProgress >= 1) {
      orbitAngle = 0
      orbitTargetAngle = 0
    }
  }

  itemTransforms.value = buildItemTransforms(elapsedTime, orbitAngle)
})

function onPress() {
  kickSpring(antennaSpring, ANTENNA_KICK_PUSH, ANTENNA_KICK_SQUASH)
  antennaSpring.flash = 1

  if (loop.isReducedMotion()) {
    loop.requestFrame()
    return
  }

  if (orbitProgress < 1) return

  playStudyOrbitSound(nextDirection)
  orbitTargetAngle = nextDirection * FULL_TURN_RAD
  orbitProgress = 0
  nextDirection = nextDirection === 1 ? -1 : 1
}
</script>

<style scoped lang="scss">
.nat-study {
  &__orbit-ring {
    fill: none;
    stroke: var(--color-blue-light);
    stroke-width: 2.5;
    stroke-dasharray: 8 10;
    opacity: 0.85;
  }

  &__spring {
    fill: none;
    stroke: #3b404c;
    stroke-width: 4.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &__glasses {
    animation: nat-study-glasses-glow 3.4s ease-in-out infinite alternate;
  }

  &__tassel {
    transform-box: fill-box;
    transform-origin: 50% 0%;
    animation: nat-study-tassel 2.8s ease-in-out infinite alternate;
  }

  &__book {
    animation: nat-study-book-float 3.2s ease-in-out infinite alternate;
  }
}

@keyframes nat-study-glasses-glow {
  from {
    opacity: 0.88;
  }

  to {
    opacity: 1;
  }
}

@keyframes nat-study-tassel {
  from {
    transform: rotate(-6deg);
  }

  to {
    transform: rotate(7deg);
  }
}

@keyframes nat-study-book-float {
  from {
    transform: translateY(0);
  }

  to {
    transform: translateY(-4px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nat-study__glasses,
  .nat-study__tassel,
  .nat-study__book {
    animation: none;
  }
}
</style>
