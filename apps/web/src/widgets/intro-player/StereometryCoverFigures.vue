<template>
  <div class="cover-sketch" :class="{ 'cover-sketch--paused': paused || hidden }" aria-hidden="true">
    <svg class="cover-sketch__drawing cover-sketch__drawing--portrait" viewBox="0 0 720 1280" preserveAspectRatio="xMidYMid slice">
      <g class="cover-sketch__cube">
        <path class="cover-sketch__line" pathLength="1" d="M12 882 87 882 124 883 124 952 87 963 12 963 Z" />
        <path class="cover-sketch__line cover-sketch__line--seam" pathLength="1" d="M87 882V963" />
      </g>
      <g class="cover-sketch__cube cover-sketch__cube--second">
        <path class="cover-sketch__line" pathLength="1" d="M615 928 641 928 658 932 658 959 630 959 615 953 Z" />
        <path class="cover-sketch__line cover-sketch__line--seam" pathLength="1" d="M615 928 630 931 658 932 M630 931V959" />
      </g>
      <g class="cover-sketch__cube cover-sketch__cube--third">
        <path class="cover-sketch__line" pathLength="1" d="M496 870 510 869 555 869 555 929 510 929 496 924 Z" />
        <path class="cover-sketch__line cover-sketch__line--seam" pathLength="1" d="M510 869V929" />
      </g>
    </svg>
    <svg class="cover-sketch__drawing cover-sketch__drawing--landscape" viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice">
      <g class="cover-sketch__cube">
        <path class="cover-sketch__line" pathLength="1" d="M19 468 145 468 207 468 207 581 145 599 19 599 Z" />
        <path class="cover-sketch__line cover-sketch__line--seam" pathLength="1" d="M145 468V599" />
      </g>
      <g class="cover-sketch__cube cover-sketch__cube--second">
        <path class="cover-sketch__line" pathLength="1" d="M1025 543 1074 542 1096 547 1096 596 1049 596 1025 590 Z" />
        <path class="cover-sketch__line cover-sketch__line--seam" pathLength="1" d="M1025 543 1049 546 1096 547 M1049 546V596" />
      </g>
      <g class="cover-sketch__cube cover-sketch__cube--third">
        <path class="cover-sketch__line" pathLength="1" d="M824 445 846 443 925 444 925 545 846 545 824 538 Z" />
        <path class="cover-sketch__line cover-sketch__line--seam" pathLength="1" d="M846 443V545" />
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const { paused = false } = defineProps<{ paused?: boolean }>()
const hidden = ref(false)

function syncVisibility() {
  hidden.value = document.hidden
}

onMounted(() => {
  syncVisibility()
  document.addEventListener('visibilitychange', syncVisibility)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', syncVisibility))
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.cover-sketch {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.cover-sketch__drawing {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;

  &--landscape {
    display: none;
  }

  @media (orientation: landscape) {
    &--portrait { display: none; }
    &--landscape { display: block; }
  }

  @include tablet {
    &--portrait { display: none; }
    &--landscape { display: block; }
  }
}

@media (orientation: portrait) {
  :global(.intro-player:fullscreen) {
    .cover-sketch__drawing--portrait { display: block; }
    .cover-sketch__drawing--landscape { display: none; }
  }
}

.cover-sketch__cube {
  --pencil-delay: 0s;

  &--second { --pencil-delay: 6s; }
  &--third { --pencil-delay: 12s; }
}

.cover-sketch__line {
  fill: none;
  stroke: #625a69;
  stroke-width: 1.15;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1.04 1.04;
  stroke-dashoffset: 1.04;
  vector-effect: non-scaling-stroke;
  opacity: 0;
  animation: pencil-outline 18s linear infinite;
  animation-delay: var(--pencil-delay);

  &--seam {
    animation-name: pencil-seam;
  }
}

.cover-sketch--paused .cover-sketch__line {
  animation-play-state: paused;
}

@keyframes pencil-outline {
  0%, 3% { stroke-dashoffset: 1.04; opacity: 0; }
  5% { opacity: .6; }
  17% { stroke-dashoffset: 0; opacity: .6; }
  24% { stroke-dashoffset: 0; opacity: .55; }
  30%, 100% { stroke-dashoffset: 0; opacity: 0; }
}

@keyframes pencil-seam {
  0%, 16% { stroke-dashoffset: 1.04; opacity: 0; }
  17% { opacity: .6; }
  23% { stroke-dashoffset: 0; opacity: .6; }
  24% { stroke-dashoffset: 0; opacity: .55; }
  30%, 100% { stroke-dashoffset: 0; opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .cover-sketch__line {
    animation: none;
  }
}
</style>
