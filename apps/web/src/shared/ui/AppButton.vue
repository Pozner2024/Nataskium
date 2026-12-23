<template>
  <component :is="to ? NuxtLink : 'button'" class="app-button" :class="`app-button--${color}`" :to="to" :type="to ? undefined : type" :disabled="to ? undefined : disabled">
    <span class="app-button__text"><slot /></span>
    <svg class="app-button__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" /></svg>
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'

withDefaults(defineProps<{
  color?: 'orange' | 'blue'
  // С адресом кнопка становится настоящей ссылкой: работает без JS и открывается в новой вкладке
  to?: string
  // Submit нужен кнопкам форм; у остальных кнопок остаётся button, чтобы не отправлять форму случайно
  type?: 'button' | 'submit'
  disabled?: boolean
}>(), { color: 'orange', to: undefined, type: 'button', disabled: false })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.app-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 280px;
  max-width: 100%;
  min-height: 52px;
  padding: 8px 14px;
  border: 0;
  border-radius: var(--radius-pill);
  color: var(--color-white);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;

  @include tablet {
    width: 320px;
    min-height: 60px;
    font-size: var(--text-l);
  }

  &:active {
    transform: scale(0.98);
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:active {
      transform: none;
    }
  }

  // Отключённая кнопка (например, пока идёт отправка) не реагирует на нажатие и наведение
  &:disabled {
    cursor: progress;
    opacity: 0.7;
    box-shadow: none;
    transform: none;
  }
}

// Решение пользователя (2026-11-01): фирменный оранжевый с белым текстом, контраст 2.52:1 ниже нормы 3:1 осознанно.
// Блика нет: он снизил бы контраст ещё сильнее
.app-button--orange {
  background: var(--color-orange);
  box-shadow: 0 10px 24px rgb(var(--rgb-orange) / 0.4);

  &:hover:not(:disabled) {
    box-shadow: 0 14px 28px rgb(var(--rgb-orange) / 0.45);
  }
}

.app-button--blue {
  background:
    linear-gradient(180deg, rgb(var(--rgb-white) / 0.16), transparent 35%),
    var(--color-blue-action);
  box-shadow: 0 10px 24px rgb(var(--rgb-blue) / 0.4);

  &:hover:not(:disabled) {
    box-shadow: 0 14px 28px rgb(var(--rgb-blue) / 0.45);
  }
}

.app-button__arrow {
  flex: none;
  width: 20px;
  height: 20px;

  @include tablet {
    width: 24px;
    height: 24px;
  }

  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .app-button:hover:not(:disabled) & {
      transform: translateX(4px);
    }
  }
}
</style>
