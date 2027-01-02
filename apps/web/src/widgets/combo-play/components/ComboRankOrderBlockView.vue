<template>
  <div class="combo-ro-play">
    <p class="combo-ro-play__sr-only" aria-live="polite">{{ moveMessage }}</p>
    <p ref="heading" class="combo-ro-play__prompt" tabindex="-1">
      {{ block.prompt || t('gameTypes.rankorder.name') }}
    </p>

    <div class="combo-ro-play__scale">
      <p v-if="block.startLabel" class="combo-ro-play__endpoint">
        <span class="combo-ro-play__dot" aria-hidden="true">1</span>
        <span>{{ block.startLabel }}</span>
      </p>

      <ol class="combo-ro-play__list" :aria-label="t('rankOrderPlay.listLabel')">
        <li
          v-for="(item, index) in orderedItems"
          :key="item.text"
          class="combo-ro-play__card"
          :class="cardClass(index)"
        >
          <img v-if="item.imageUrl" class="combo-ro-play__thumb" :src="item.imageUrl" alt="" draggable="false">
          <span class="combo-ro-play__text">{{ item.text }}</span>

          <span
            v-if="checkState"
            class="combo-ro-play__badge"
            :class="checkState.correctPositions[index] ? 'combo-ro-play__badge--correct' : 'combo-ro-play__badge--wrong'"
            role="img"
            :aria-label="checkState.correctPositions[index] ? t('rankOrderPlay.correctPosition') : t('rankOrderPlay.wrongPosition')"
          >
            {{ checkState.correctPositions[index] ? '✓' : '✕' }}
          </span>

          <div class="combo-ro-play__arrows">
            <button
              class="combo-ro-play__arrow"
              type="button"
              :disabled="disabled || index === 0"
              :aria-label="t('rankOrderPlay.moveUp', { text: item.text })"
              @click="move(index, index - 1, $event)"
            >
              ↑
            </button>
            <button
              class="combo-ro-play__arrow"
              type="button"
              :disabled="disabled || index === orderedItems.length - 1"
              :aria-label="t('rankOrderPlay.moveDown', { text: item.text })"
              @click="move(index, index + 1, $event)"
            >
              ↓
            </button>
          </div>
        </li>
      </ol>

      <p v-if="block.endLabel" class="combo-ro-play__endpoint">
        <span class="combo-ro-play__dot" aria-hidden="true">{{ orderedItems.length }}</span>
        <span>{{ block.endLabel }}</span>
      </p>
    </div>

    <button class="combo-ro-play__submit" type="button" :disabled="disabled" @click="submit">
      {{ t('play.shortAnswer.submit') }}
    </button>

    <div
      v-if="checkState"
      class="combo-ro-play__feedback"
      :class="allCorrect ? 'combo-ro-play__feedback--correct' : 'combo-ro-play__feedback--wrong'"
    >
      <p class="combo-ro-play__verdict">
        {{ t(allCorrect ? 'play.shortAnswer.verdictCorrect' : 'play.shortAnswer.verdictWrong') }}
      </p>
      <p v-if="!allCorrect" class="combo-ro-play__right">
        {{ t('play.shortAnswer.correctAnswer', { answer: checkState.correctOrder.join(' → ') }) }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import type { PlayComboAnswer, PlayComboBlock, PlayComboCheckResponse } from '@/entities/combo'
import { keepArrowFocus } from '@/features/play-session'
import { focusInPlace } from '@/shared'

type RankOrderBlock = Extract<PlayComboBlock, { kind: 'rankorder' }>
type RankOrderAnswer = Extract<PlayComboAnswer, { kind: 'rankorder' }>
type RankOrderCheck = Extract<PlayComboCheckResponse, { kind: 'rankorder' }>

const props = defineProps<{
  block: RankOrderBlock
  savedAnswer: RankOrderAnswer | null
  checkState: RankOrderCheck | null
  disabled: boolean
}>()

const emit = defineEmits<{
  submit: [answer: RankOrderAnswer]
}>()

const { t } = useI18n()
const heading = useTemplateRef<HTMLElement>('heading')

function buildInitialOrder(): RankOrderBlock['items'] {
  if (!props.savedAnswer) return props.block.items.map((item) => ({ ...item }))
  const byText = new Map(props.block.items.map((item) => [item.text, item]))
  const restored = props.savedAnswer.order
    .map((text) => byText.get(text))
    .filter((item): item is RankOrderBlock['items'][number] => item !== undefined)
  return restored.length === props.block.items.length ? restored : props.block.items.map((item) => ({ ...item }))
}

const orderedItems = ref<RankOrderBlock['items']>(buildInitialOrder())
const allCorrect = computed(() => props.checkState !== null && props.checkState.correctPositions.every(Boolean))

function cardClass(index: number): Record<string, boolean> {
  if (!props.checkState) return {}
  const ok = props.checkState.correctPositions[index] === true
  return {
    'combo-ro-play__card--correct': ok,
    'combo-ro-play__card--wrong': !ok,
  }
}

const moveMessage = ref('')

function move(fromIndex: number, toIndex: number, event: Event): void {
  if (props.disabled) return
  if (toIndex < 0 || toIndex >= orderedItems.value.length || fromIndex === toIndex) return
  const next = [...orderedItems.value]
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return
  next.splice(toIndex, 0, moved)
  orderedItems.value = next
  moveMessage.value = t('rankOrderPlay.movedTo', { text: moved.text, place: toIndex + 1, total: next.length })
  void keepArrowFocus(event)
}

function submit(): void {
  if (props.disabled) return
  emit('submit', {
    kind: 'rankorder',
    order: orderedItems.value.map((item) => item.text),
  })
}

defineExpose({ focus: () => focusInPlace(heading.value) })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.combo-ro-play {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.combo-ro-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.combo-ro-play__prompt {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.combo-ro-play__scale {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.combo-ro-play__endpoint {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  align-self: center;
  margin: 0;
  padding: 4px 12px 4px 6px;
  border: 1px solid var(--g-line);
  border-radius: var(--radius-pill);
  background: var(--g-surface);
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 700;
  max-width: 100%;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.combo-ro-play__dot {
  display: grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 5px;
  border-radius: var(--radius-pill);
  background: var(--g-accent);
  color: var(--g-on-accent);
  font-family: var(--font-display);
  font-size: var(--text-xs);
  font-weight: 700;
}

.combo-ro-play__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.combo-ro-play__card {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 54px;
  padding: 8px 10px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);

  &--correct {
    border-color: var(--g-ok);
    background: var(--g-ok-soft);
  }

  &--wrong {
    border-color: var(--g-bad);
    background: var(--g-bad-soft);
  }
}

.combo-ro-play__thumb {
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-xs);
  object-fit: cover;
}

.combo-ro-play__text {
  flex: 1;
  min-width: 0;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
  @include hyphenate-long-words(8, 3);
}

.combo-ro-play__badge {
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  color: var(--color-white);
  font-size: var(--text-s);
  font-weight: 700;

  &--correct {
    background: var(--color-green-dark);
  }

  &--wrong {
    background: var(--color-orange-dark);
  }
}

.combo-ro-play__arrows {
  display: flex;
  flex: none;
  gap: 4px;
}

.combo-ro-play__arrow {
  display: grid;
  place-items: center;
  width: 38px;
  height: 36px;
  border: 1px solid var(--g-line);
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--g-text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }
}

.combo-ro-play__submit {
  @include play-action;
  width: 100%;
}

.combo-ro-play__feedback {
  padding: 12px 16px;
  border-radius: var(--radius-m);
  text-align: center;

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-bad);
  }
}

.combo-ro-play__verdict,
.combo-ro-play__right {
  margin: 0;
  font-size: var(--text-s);
  line-height: 1.4;
}

.combo-ro-play__verdict {
  font-weight: 700;
}

.combo-ro-play__right {
  margin-top: 4px;
}
</style>
