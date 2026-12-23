<template>
  <section ref="root" class="pre-footer" :class="{ 'pre-footer--paused': isPaused }" aria-labelledby="pre-footer-title">
    <div class="pre-footer__content">
      <h2 id="pre-footer-title" class="pre-footer__title">
        {{ t('preFooter.titleStart') }} <span class="pre-footer__accent">{{ t('preFooter.titleAccent') }}</span>
      </h2>

      <p class="pre-footer__description">{{ t('preFooter.description') }}</p>

      <AppButton class="pre-footer__button" color="blue" :to="localePath(TEACHER_PATHS.create)">{{ t('preFooter.cta') }}</AppButton>
    </div>

    <div class="pre-footer__nat">
      <div class="pre-footer__stars" :class="{ 'pre-footer__stars--loaded': isStarsLoaded }">
        <TwinklingStars :big-stars="BIG_STARS" :small-stars="SMALL_STARS" :seed="STARS_SEED" />
      </div>
      <NatBulb class="pre-footer__robot" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { useI18n, useLocalePath } from '#imports'
import { AppButton, TEACHER_PATHS, TwinklingStars, useOffscreenPause, type StarPoint } from '@/shared'
import { NAT_SCENE_LOADERS } from '@/shared/nat'

const NatBulb = defineAsyncComponent(NAT_SCENE_LOADERS.bulb)

const { t } = useI18n()
const localePath = useLocalePath()
const root = useTemplateRef<HTMLElement>('root')
const { isPaused } = useOffscreenPause(root)

const STARS_LOAD_MARGIN = '200px'
const isStarsLoaded = ref(false)
let starsObserver: IntersectionObserver | undefined

onMounted(() => {
  if (!root.value || typeof IntersectionObserver === 'undefined') {
    isStarsLoaded.value = true
    return
  }
  starsObserver = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      isStarsLoaded.value = true
      starsObserver?.disconnect()
      starsObserver = undefined
    },
    { rootMargin: STARS_LOAD_MARGIN },
  )
  starsObserver.observe(root.value)
})

onUnmounted(() => {
  starsObserver?.disconnect()
})

const STARS_SEED = 23

const BIG_STARS: StarPoint[] = [
  [8, 30], [88, 22], [27, 62], [71, 70], [93, 58], [14, 84], [52, 92],
]

const SMALL_STARS: StarPoint[] = [
  [20, 15], [57, 10], [39, 40], [61, 28], [80, 45], [24, 40], [5, 55],
  [66, 52], [47, 70], [33, 88], [84, 84], [97, 90],
]
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

// --rgb-night-sky — цвет верха sky.webp
.pre-footer {
  --overlap: 40px;
  --padding-bottom: 24px;

  position: relative;
  z-index: var(--z-pre-footer);
  // Наезд на 1px на секцию выше: при дробной высоте той секции иначе проступает щель с фоном страницы
  margin-top: -1px;
  margin-bottom: calc(-1 * var(--overlap));
  padding: 32px var(--gutter) calc(var(--padding-bottom) + var(--overlap));
  text-align: center;

  @include tablet {
    padding-top: 48px;
  }

  @include desktop {
    padding-top: 64px;
  }
  background:
    linear-gradient(
        to bottom,
        rgb(var(--rgb-night-sky)) 0%,
        rgb(var(--rgb-night-sky) / 0.9) 25%,
        rgb(var(--rgb-night-sky) / 0.5) 50%,
        rgb(var(--rgb-night-sky) / 0.1) 75%,
        rgb(var(--rgb-night-sky) / 0) 100%
      )
      // +1px: при дробной высоте секции между слоями иначе остаётся щель в пиксель
      bottom / 100% calc(var(--overlap) + 1px) no-repeat,
    linear-gradient(
        to bottom,
        var(--color-white) 0%,
        #edf6ff 18%,
        var(--bg-end) 40%,
        #91b8e9 62%,
        var(--color-blue) 80%,
        // Стопы до конца подобраны по кривой smootherstep: иначе на стыке с небом виден излом
        #416fef 84%,
        #305dd9 88%,
        #1743bb 92%,
        #0631a5 96%,
        rgb(var(--rgb-night-sky)) 100%
      )
      top / 100% calc(100% - var(--overlap)) no-repeat;
}

.pre-footer--paused :deep(*),
.pre-footer--paused :deep(*::before),
.pre-footer--paused :deep(*::after) {
  animation-play-state: paused !important;
}

// Почему скрываем, а не только ставим на паузу — см. NatRobot.vue
.pre-footer--paused .pre-footer__stars {
  visibility: hidden;
}

.pre-footer__content {
  @include container;

  max-width: 680px;
}

.pre-footer__title {
  @include section-title;

  margin: 0 0 16px;
}

.pre-footer__accent {
  color: var(--color-blue);
}

.pre-footer__description {
  @include body-text;

  margin-bottom: 32px;
}

.pre-footer__button {
  margin-inline: auto;
}

.pre-footer__nat {
  --nat-unit: 0.34px;
  --nat-gap: 32px;
  --focus-color: var(--color-white);

  position: relative;
  display: flex;
  justify-content: center;
  margin-top: var(--nat-gap);

  @include tablet {
    --nat-unit: 0.44px;
  }

  @include desktop {
    --nat-unit: 0.52px;
  }
}

.pre-footer__stars {
  --star-size: 18px;
  --star-small-size: 6px;

  position: absolute;
  inset: calc(-1 * var(--nat-gap)) calc(-1 * var(--gutter)) calc(-1 * var(--padding-bottom));
  mix-blend-mode: screen;
  mask-image: linear-gradient(to bottom, transparent, var(--color-white) 35%);
  pointer-events: none;

  &--loaded {
    background: url('./images/stars.webp') top center / 266px auto;
  }
}

// Позиционирован, чтобы рисоваться поверх звёзд, которые идут раньше в разметке
.pre-footer__robot {
  position: relative;

  // Фон вокруг робота идёт от светлого к тёмному: ни один цвет рамки не даёт на нём 3:1,
  // поэтому рамка лежит на тёмной подложке. 13px — отступ рамки 8px, её толщина 2px и край 3px
  &:focus-visible {
    box-shadow: 0 0 0 13px rgb(var(--rgb-night) / 0.5);
  }
}
</style>
