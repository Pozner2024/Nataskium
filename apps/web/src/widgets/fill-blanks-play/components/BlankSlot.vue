<template>
  <span
    ref="root"
    class="blank-slot"
    :class="{
      'blank-slot--armed': armed,
      'blank-slot--target': picked !== null && !armed,
      'blank-slot--over': over && !ghost,
      'blank-slot--filled': placed !== null && !ghost,
    }"
  >
    <span v-if="placed !== null" class="blank-slot__cell">
      <WordChip
        ref="chip"
        :class="{ 'blank-slot__chip--covered': showReplace }"
        :text="placed"
        placed
        :picked="placedPicked"
        :ghost="ghost"
        :disabled="disabled"
        :aria-label="placedLabel"
        @pointerdown="emit('chipPress', $event)"
        @click="emit('chipClick')"
        @keydown.delete.prevent="emit('remove')"
      />
      <!-- Подсказка лежит поверх слова: ширина и высота пропуска не скачут под пальцем -->
      <span v-if="showReplace" class="blank-slot__replace">
        {{ t('fillBlanksPlay.replaceTitle') }}
      </span>
    </span>

    <button
      v-else
      ref="drop"
      class="blank-slot__drop"
      type="button"
      :disabled="disabled"
      :aria-label="emptyAriaLabel"
      @click="emit('place')"
    >
      <svg v-if="armed || picked !== null || over" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 18h14" />
      </svg>
    </button>
  </span>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { focusInPlace } from '@/shared'
import WordChip from './WordChip.vue'

const props = defineProps<{
  number: number
  // Слово в пропуске; null — пусто
  placed: string | null
  // Слово, выбранное тапом (запасной путь)
  picked: string | null
  placedPicked: boolean
  // Слово в руке: пустые пропуски подсвечиваются
  armed: boolean
  // Слово в руке над этим пропуском
  over: boolean
  overWord: string | null
  // Слово этого пропуска сейчас в руке
  ghost: boolean
  disabled: boolean
}>()

const emit = defineEmits<{
  place: []
  chipPress: [event: PointerEvent]
  chipClick: []
  // Delete или Backspace на поставленном слове: слово возвращается в банк
  remove: []
}>()

const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')
const drop = useTemplateRef<HTMLButtonElement>('drop')
const chip = useTemplateRef<{ $el: HTMLElement }>('chip')

const showReplace = computed(() => props.placed !== null && !props.ghost && props.over && props.overWord !== null)

const emptyAriaLabel = computed(() => {
  if (props.picked) return t('fillBlanksPlay.placeLabel', { number: props.number, word: props.picked })
  return t('fillBlanksPlay.emptyLabel', { number: props.number })
})

const placedLabel = computed(() => {
  const base = { number: props.number, placed: props.placed ?? '' }
  if (props.picked && !props.placedPicked) return t('fillBlanksPlay.replaceLabel', { ...base, word: props.picked })
  return t('fillBlanksPlay.placedLabel', base)
})

function focus(): void {
  focusInPlace(drop.value ?? chip.value?.$el)
}

defineExpose({ root, focus })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

// Запас под липкий лоток: фокус с клавиатуры не прячет пропуск под словами
$tray-clearance: 200px;
$slot-margin-inline: 3px;

.blank-slot {
  position: relative;
  display: inline-flex;
  align-items: center;
  max-width: calc(100% - 2 * #{$slot-margin-inline});
  margin-inline: $slot-margin-inline;
  vertical-align: middle;
}

.blank-slot button {
  scroll-margin-top: $tray-clearance;

  @include tablet-or-phone-landscape {
    scroll-margin-top: 16px;
  }
}

.blank-slot__cell {
  position: relative;
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
}

.blank-slot__drop {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 96px;
  min-height: 40px;
  margin: 0;
  padding: 4px 10px;
  border: 2px dashed var(--g-accent);
  border-radius: var(--radius-s);
  background: var(--g-surface);
  color: var(--g-muted);
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    box-shadow 0.2s ease;

  @include tablet-or-phone-landscape {
    min-width: 108px;
    min-height: 42px;
  }

  @include desktop {
    min-height: 44px;
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: default;
  }

  svg {
    flex: none;
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.blank-slot--armed .blank-slot__drop,
.blank-slot--target .blank-slot__drop {
  background: var(--g-accent-soft);
  color: var(--g-text);
}

.blank-slot--over .blank-slot__drop {
  border-style: solid;
  border-color: var(--g-accent);
  background: var(--g-accent-soft);
  box-shadow: 0 0 0 3px var(--g-accent-soft);
  color: var(--g-text);
}

.blank-slot__replace {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 2px 8px;
  border: 2px solid var(--g-accent);
  border-radius: var(--radius-s);
  background: var(--g-accent-soft);
  color: var(--g-text);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.blank-slot__chip--covered {
  visibility: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .blank-slot__drop {
    transition: none;
  }
}
</style>
