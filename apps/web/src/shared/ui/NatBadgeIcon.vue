<template>
  <svg
    ref="root"
    class="nat-badge-icon"
    :width="size"
    :height="size"
    viewBox="460 180 284 328"
    fill="none"
    aria-hidden="true"
  >
    <path
      class="nat-badge-icon__antenna"
      d="M584.5 186.4c-18 7.5-26.3 29.4-17.7 46.9 3.8 7.6 11 14.7 17.7 17.3l4.5 1.7 0 16.8 0 16.9 8-0 8-0 0-17c0-15.4 0.2-17.1 1.8-17.6 8.5-2.7 17.8-10.7 21.3-18.7 5.4-11.9 2.5-28.5-6.6-38.5-8.5-9.5-24.7-12.9-37-7.8z"
    />
    <path
      class="nat-badge-icon__body"
      fill-rule="evenodd"
      d="M573.6 287.6c-61.3 11.1-109.1 69.8-102.8 126.1 6.4 56.1 50.3 95 110.7 98.1 35.7 1.9 65.1-5.1 84.8-20.2 5.8-4.4 5.7-4.4 5.7-0.1 0 10.1 3.2 11.5 26.9 11.5 18.5-0 18.9-0 21.4-2.4 1.4-1.3 2.9-3.5 3.2-4.8 0.3-1.3 0.4-26.2 0.2-55.3-0.4-59-0.3-57.8-7.7-76.2-15.2-37.9-55.1-69.4-97.4-76.8-11-1.9-34.2-1.9-45 0.1zm47.6 50.8c24.2 6.2 40.8 20.7 48.3 42.3 11.7 33.6-0.9 66.7-31.1 81.4-22.6 11.1-61.7 11-84.3-0.2-38.4-19-46.8-73.6-16.2-104.7 19-19.2 52.2-26.7 83.3-18.8z"
    />
    <g ref="eyesOpen" class="nat-badge-icon__eyes-open">
      <rect class="nat-badge-icon__eye" x="550" y="376" width="30" height="64" rx="15" />
      <rect class="nat-badge-icon__eye" x="614" y="376" width="30" height="64" rx="15" />
    </g>
    <g class="nat-badge-icon__eyes-happy">
      <path d="M549 418 Q565 386 581 418" />
      <path d="M613 418 Q629 386 645 418" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useNatEyes } from '../lib'

const props = withDefaults(
  defineProps<{
    size?: number
    paused?: boolean
  }>(),
  {
    size: 40,
    paused: false,
  },
)

const root = useTemplateRef<SVGSVGElement>('root')
const eyesOpen = useTemplateRef<SVGGElement>('eyesOpen')
const isPaused = computed(() => props.paused)

const { triggerHappy } = useNatEyes({
  root,
  eyesOpen,
  blinkClass: 'nat-badge-icon__eyes-open--blink',
  happyClass: 'nat-badge-icon--happy',
  paused: isPaused,
})

defineExpose({ triggerHappy })
</script>

<style scoped lang="scss">
$happy-eye-width: 16;

.nat-badge-icon {
  display: block;
}

.nat-badge-icon__antenna {
  fill: var(--color-blue-light);
}

.nat-badge-icon__body,
.nat-badge-icon__eye {
  fill: var(--color-white);
}

.nat-badge-icon__eye {
  transform-box: fill-box;
  transform-origin: center;
}

.nat-badge-icon__eyes-open--blink .nat-badge-icon__eye {
  animation: nat-badge-blink 0.17s ease-in-out;
}

.nat-badge-icon__eyes-happy {
  fill: none;
  stroke: var(--color-white);
  stroke-width: $happy-eye-width;
  stroke-linecap: round;
  opacity: 0;
}

.nat-badge-icon--happy .nat-badge-icon__eyes-open {
  opacity: 0;
}

.nat-badge-icon--happy .nat-badge-icon__eyes-happy {
  opacity: 1;
}

@keyframes nat-badge-blink {
  50% {
    transform: scaleY(0.08);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nat-badge-icon__eyes-open--blink .nat-badge-icon__eye {
    animation: none;
  }
}
</style>
