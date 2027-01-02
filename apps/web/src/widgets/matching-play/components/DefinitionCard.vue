<template>
  <li
    ref="root"
    class="definition-card"
    :class="{
      'definition-card--armed': armed,
      'definition-card--target': picked !== null && !armed,
      'definition-card--over': over,
      'definition-card--filled': placed !== null && !ghost,
    }"
  >
    <p class="definition-card__text">
      <span class="definition-card__sr-only">{{ t('matchingPlay.definitionNumber', { number }) }}</span>{{ text }}
    </p>

    <div v-if="placed !== null && !ghost" class="definition-card__cell">
      <TermChip
        ref="chip"
        :class="{ 'definition-card__chip--covered': over && overTerm }"
        :text="placed"
        placed
        :picked="placedPicked"
        :disabled="disabled"
        :aria-label="placedLabel"
        @pointerdown="emit('chipPress', $event)"
        @click="emit('chipClick')"
        @keydown.delete.prevent="emit('remove')"
      />
      <!-- Подсказка лежит поверх слова: высота ряда не меняется под пальцем, иначе соседние клетки съезжают -->
      <span v-if="over && overTerm" class="definition-card__replace">
        {{ t('matchingPlay.replaceTitle') }}
        <span class="definition-card__replace-hint">{{ t('matchingPlay.replaceHint', { term: placed }) }}</span>
      </span>
    </div>

    <button
      v-else
      ref="drop"
      class="definition-card__cell definition-card__drop"
      type="button"
      :disabled="disabled"
      :aria-label="picked ? t('matchingPlay.placeLabel', { number, text, term: picked }) : t('matchingPlay.emptyLabel', { number, text })"
      @click="emit('place')"
    >
      <svg v-if="!over" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M7.5 9.5 12 14l4.5-4.5M4 15v4h16v-4" /></svg>
      {{ dropText }}
    </button>
  </li>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { focusInPlace } from '@/shared'
import TermChip from './TermChip.vue'

const props = defineProps<{
  number: number
  text: string
  // Слово, стоящее у определения; null — пусто
  placed: string | null
  // Слово, выбранное тапом (запасной путь)
  picked: string | null
  placedPicked: boolean
  // Слово в руке: все клетки — цели
  armed: boolean
  // Слово в руке над этим рядом
  over: boolean
  overTerm: string | null
  // Слово этого ряда сейчас в руке
  ghost: boolean
  disabled: boolean
}>()

const emit = defineEmits<{
  place: []
  chipPress: [event: PointerEvent]
  chipClick: []
  // Delete или Backspace на поставленном слове: слово возвращается к словам
  remove: []
}>()

const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')
const drop = useTemplateRef<HTMLButtonElement>('drop')
const chip = useTemplateRef<{ $el: HTMLElement }>('chip')

const dropText = computed(() => {
  if (props.over) return t('matchingPlay.dropRelease')
  if (props.picked) return t('matchingPlay.tapToPlace', { term: props.picked })
  return t('matchingPlay.dropHere')
})

const placedLabel = computed(() => {
  const base = { number: props.number, text: props.text, placed: props.placed ?? '' }
  if (props.picked && !props.placedPicked) return t('matchingPlay.replaceLabel', { ...base, term: props.picked })
  return t('matchingPlay.placedLabel', base)
})

function focus(): void {
  focusInPlace(drop.value ?? chip.value?.$el)
}

defineExpose({ root, focus })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

// Запас под липкий лоток: фокус с клавиатуры не прячет клетку под словами
$tray-clearance: 200px;

// Ряд: клетка для слова слева, определение справа, без карточки — как у Wordwall
.definition-card {
  position: relative;
  display: grid;
  grid-template-columns: clamp(132px, 38%, 164px) minmax(0, 1fr);
  grid-template-areas: 'cell text';
  gap: 10px;
  align-items: center;
  padding: 5px 0;
  transition:
    background-color 0.2s ease,
    box-shadow 0.2s ease;

  @include tablet-or-phone-landscape {
    grid-template-columns: 150px minmax(0, 1fr);
    gap: 0 16px;
    padding: 6px 0;

    // Колонке определений тесно (640×360, масштаб 200%): определение встаёт над клеткой
    @container (max-width: 300px) {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'text' 'cell';
      gap: 6px;
    }
  }

  @include desktop {
    grid-template-columns: clamp(150px, 42%, 280px) minmax(0, 1fr);
    gap: 0 20px;
  }
}

// Корень TermChip получает scope родителя, поэтому правило действует и на поставленное слово
.definition-card button {
  scroll-margin-top: $tray-clearance;

  @include tablet-or-phone-landscape {
    scroll-margin-top: 16px;
  }
}

.definition-card__text {
  grid-area: text;
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-s);
  font-weight: 500;
  line-height: 1.4;
  overflow-wrap: break-word;
  @include hyphenate-long-words;

  @include tablet-or-phone-landscape {
    font-size: var(--text-m);
    max-width: 62ch;
    line-height: 1.45;
  }

  @include desktop {
    font-size: var(--text-l);
  }
}

.definition-card__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.definition-card__cell {
  position: relative;
  display: flex;
  grid-area: cell;
  align-items: center;
  justify-content: center;
  min-width: 0;
}

// Пустая клетка: пунктир «Перетащите слово сюда»
.definition-card__drop {
  gap: 6px;
  width: 100%;
  min-height: var(--matching-row, 52px);
  margin: 0;
  padding: 4px 8px;
  border: 3px dashed var(--g-accent);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-muted);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;
  @include hyphenate-long-words(10, 3);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: default;
  }

  svg {
    flex: none;
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.definition-card--armed .definition-card__drop,
.definition-card--target .definition-card__drop {
  background: var(--g-accent-soft);
  color: var(--g-text);
}

// Подсказка с выбранным словом длинная: без значка ей хватает меньшего числа строк
.definition-card--target .definition-card__drop svg {
  display: none;
}

// Под пальцем подсвечивается весь ряд: видно, к какому определению встанет слово
.definition-card--over {
  margin-inline: -8px;
  border-radius: var(--radius-m);
  padding-inline: 8px;
  background: var(--g-accent-soft);
  box-shadow: inset 0 0 0 2px var(--g-accent);

  .definition-card__drop {
    border-style: solid;
    color: var(--g-text);
    font-weight: 700;
  }
}

.definition-card__replace {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
  padding: 4px 10px;
  border: 3px solid var(--g-accent);
  border-radius: var(--radius-m);
  background: var(--g-accent-soft);
  color: var(--g-text);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.25;
}

// На узкой клетке телефона — только «Заменить?»: две строки подсказки в неё не помещаются
.definition-card__replace-hint {
  display: none;
  font-size: var(--text-s);
  font-weight: 600;

  @include tablet-or-phone-landscape {
    display: block;
  }
}

.definition-card__chip--covered {
  visibility: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .definition-card,
  .definition-card__drop {
    transition: none;
  }
}
</style>
