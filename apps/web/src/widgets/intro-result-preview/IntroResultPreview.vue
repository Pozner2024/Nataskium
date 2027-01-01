<template>
  <main class="intro-result-preview">
    <section class="intro-result-preview-result">
      <h1 class="intro-result-preview-result__title">{{ title }}: задание завершено!</h1>
      <p class="intro-result-preview-result__percent">80%</p>
      <p class="intro-result-preview-result__grade">Оценка: 8</p>
      <p class="intro-result-preview-result__stat">Правильно: 4 из 5</p>
      <button class="intro-result-preview-result__again" type="button" @click="emit('restart')">Пройти ещё раз</button>
    </section>
  </main>
</template>

<script setup lang="ts">
import { usePlayerResult } from '@/features/play-session'

defineProps<{ title: string }>()
const emit = defineEmits<{ restart: [] }>()

// Только демонстрационный итог: не создаёт задание и не обращается к API.
usePlayerResult(() => true)
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.intro-result-preview {
  display: flex;
  flex-direction: column;
}

.intro-result-preview-result {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-block: auto;
  text-align: center;
  color: var(--g-text);

  @include tablet {
    width: 100%;
    max-width: 560px;
    margin-inline: auto;
  }

  &__title {
    margin: 0;
    font-size: var(--text-l);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  &__percent {
    margin: 12px 0 0;
    color: var(--g-accent);
    font-family: var(--font-display);
    font-size: var(--text-7xl);
    font-weight: 700;
    line-height: 1.1;
  }

  &__grade {
    margin: 16px 0 0;
    padding: 8px 20px;
    border-radius: var(--radius-pill);
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 2px var(--g-ok);
    font-size: var(--text-2xl);
    font-weight: 700;
  }

  &__stat {
    margin: 12px 0 0;
    font-size: var(--text-l);
    font-weight: 600;
  }

  &__again {
    @include play-action;

    margin-top: 28px;
  }
}
</style>
