<template>
  <component
    :is="lifted ? 'div' : 'button'"
    class="word-chip"
    :class="{
      'word-chip--placed': placed,
      'word-chip--picked': picked,
      'word-chip--ghost': ghost,
      'word-chip--lifted': lifted,
    }"
    :type="lifted ? undefined : 'button'"
    :aria-pressed="lifted ? undefined : picked"
    :aria-hidden="lifted ? 'true' : undefined"
  >
    <span class="word-chip__grip" aria-hidden="true">
      <svg viewBox="0 0 14 22">
        <circle cx="4" cy="4" r="2" />
        <circle cx="10" cy="4" r="2" />
        <circle cx="4" cy="11" r="2" />
        <circle cx="10" cy="11" r="2" />
        <circle cx="4" cy="18" r="2" />
        <circle cx="10" cy="18" r="2" />
      </svg>
    </span>
    <span class="word-chip__text">{{ text }}</span>
  </component>
</template>

<script setup lang="ts">
defineProps<{
  text: string
  // Стоит в пропуске: компактная плашка внутри строки текста
  placed?: boolean
  picked?: boolean
  // Место, откуда слово взяли перетаскиванием
  ghost?: boolean
  // Копия слова «в руке», следует за пальцем
  lifted?: boolean
}>()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

// Плоская плитка с точками-ручкой: видно, что её можно взять. Цвета — тема проигрывателя
.word-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 48px;
  margin: 0;
  padding: 8px 16px 8px 10px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-chip);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.25;
  text-align: start;
  cursor: grab;
  // Свайп вбок листает лоток на телефоне, вниз или по диагонали — берёт слово
  touch-action: pan-x;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      border-color: var(--g-accent);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: default;
  }
}

.word-chip__grip {
  display: grid;
  flex: none;
  place-items: center;
  width: 18px;
  color: var(--g-accent);

  svg {
    width: 12px;
    height: 19px;
    fill: currentcolor;
  }
}

.word-chip__text {
  min-width: 0;
  overflow-wrap: anywhere;
  hyphens: auto;
}

.word-chip--placed {
  width: auto;
  min-width: 84px;
  min-height: 40px;
  gap: 6px;
  padding: 5px 12px 5px 8px;
  border-radius: var(--radius-s);
  font-size: var(--text-m);
  line-height: 1.3;
  touch-action: none;

  @include tablet-or-phone-landscape {
    min-height: 42px;
    font-size: var(--text-l);
  }

  @include desktop {
    min-height: 44px;
  }
}

.word-chip--picked {
  border-color: var(--g-accent);
  background: var(--g-accent-soft);
  box-shadow: 0 0 0 3px var(--g-accent-soft);
}

.word-chip--ghost {
  border: 2px dashed var(--g-line);
  background: none;
  color: transparent;

  .word-chip__grip {
    visibility: hidden;
  }
}

// Копия в руке — position: fixed у родителя; transform здесь на самой плитке, а не на её предках
.word-chip--lifted {
  border-color: var(--color-white);
  background: var(--g-hand);
  box-shadow: 0 22px 40px rgb(0 0 0 / 0.45);
  color: var(--color-white);
  transform: translate3d(var(--lift-x, 0), var(--lift-y, 0), 0) rotate(-3deg) scale(1.06);
  transition: none;
  cursor: grabbing;
  pointer-events: none;

  .word-chip__grip {
    color: rgb(var(--rgb-white) / 0.78);
  }
}

@media (prefers-reduced-motion: reduce) {
  .word-chip {
    transition: none;
  }

  .word-chip--lifted {
    transform: translate3d(var(--lift-x, 0), var(--lift-y, 0), 0);
  }
}
</style>
