<template>
  <footer ref="root" class="app-footer" :class="{ 'app-footer--paused': isPaused }">
    <FooterCity class="app-footer__city" :shown="wasNear" />
    <div class="app-footer__nav">
      <FooterNav class="app-footer__nav-inner" />
    </div>
    <div class="app-footer__bottom">
      <NuxtLink class="app-footer__logo" :to="localePath('/')">
        <AppLogo on-dark />
      </NuxtLink>
      <!-- Название не повторяем: его даёт лого рядом -->
      <p class="app-footer__copyright">© {{ currentYear }}</p>
      <LanguageSwitcher class="app-footer__language" />
    </div>
  </footer>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useLocalePath, useState } from '#imports'
import { LanguageSwitcher } from '@/features/language-switcher'
import { AppLogo, useOffscreenPause } from '@/shared'
import FooterCity from './components/FooterCity.vue'
import FooterNav from './components/FooterNav.vue'

const PAGE_SETTLE_MS = 1500

const localePath = useLocalePath()
const root = useTemplateRef<HTMLElement>('root')
const { isPaused, wasNear } = useOffscreenPause(root, { settleMs: PAGE_SETTLE_MS })
// Через useState клиент берёт год сервера: на границе года и в разных поясах они расходятся, и гидратация сломалась бы
const currentYear = useState('footer-year', () => new Date().getFullYear())
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.app-footer {
  --focus-color: var(--color-white);

  overflow: hidden;
  background: var(--color-night);
}

.app-footer--paused :deep(*),
.app-footer--paused :deep(*::before),
.app-footer--paused :deep(*::after) {
  animation-play-state: paused !important;
}

// Почему скрываем, а не только ставим на паузу — см. NatRobot.vue
.app-footer--paused .app-footer__city {
  visibility: hidden;
}

.app-footer__nav {
  position: relative;
  isolation: isolate;
  padding: 24px var(--gutter);

  @include tablet {
    padding: 32px var(--gutter);
  }

  @include desktop {
    padding: 40px var(--gutter);
  }

  // Узор только в левом нижнем углу блока, к остальной части плавно угасает
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    // Узор как в ночной теме интро Nataskium: синяя плата
    opacity: 0.6;
    background: url($board-pattern) 0 0 / #{$board-tile-size} auto repeat;
    -webkit-mask-image: radial-gradient(ellipse 73% 100% at 0% 100%, #000 0%, transparent 100%);
            mask-image: radial-gradient(ellipse 73% 100% at 0% 100%, #000 0%, transparent 100%);
  }

}

.app-footer__nav-inner {
  @include container;
}

.app-footer__bottom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-inline: var(--gutter);
  // Запас справа под фиксированный лаунчер NatAssistant в правом нижнем углу
  padding: 6px 96px 10px 0;
  border-top: 1px solid rgb(var(--rgb-night-text) / 0.2);

  @include tablet {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    padding: 12px 0 16px;
  }
}

.app-footer__language {
  color: var(--color-night-text);

  @include tablet {
    justify-self: end;
    // Запас справа под фиксированный лаунчер NatAssistant, чтобы © оставался строго по центру полосы
    margin-right: 100px;
  }

  :deep(.language-switcher__trigger) {
    min-height: 36px;
    padding: 0;
    border-radius: 4px;
    font-size: var(--text-s);

    @include tablet {
      font-size: var(--text-m);
    }

    &:hover,
    &:focus-visible {
      background: none;
      color: var(--color-white);
    }
  }

  :deep(.language-switcher__menu) {
    @include tablet {
      right: 0;
      left: auto;
    }
  }
}

.app-footer__logo {
  display: flex;
  align-items: center;
  // Не меньше 120px: иначе глаза робо-«a» меньше 2px и моргание с улыбкой не читаются
  width: 120px;
  min-height: 44px;
}

.app-footer__copyright {
  margin: 0;
  padding-top: 4px;
  color: var(--color-night-text);
  font-size: var(--text-s);

  @include tablet {
    justify-self: center;
    padding-top: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-footer :deep(*),
  .app-footer :deep(*::before),
  .app-footer :deep(*::after) {
    animation: none !important;
  }
}
</style>
