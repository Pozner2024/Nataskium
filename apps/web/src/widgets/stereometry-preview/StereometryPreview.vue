<template>
  <main class="stereometry-preview">
    <button
      v-if="finished"
      type="button"
      class="stereometry-preview__restart"
      @click="emit('restart')"
    >
      Ещё раз
    </button>
    <EntranceCard
      v-else
      class="stereometry-preview__card"
      :swap-key="index"
      items=".stereometry-preview__title, .stereometry-preview__hint, .stereometry-preview__choice, .stereometry-preview__progress"
      @landed="ready = true"
    >
      <h1 class="stereometry-preview__title" aria-live="polite">{{ question.title }}</h1>
      <p class="stereometry-preview__hint">Выберите 1 ответ</p>
      <div class="stereometry-preview__choices">
        <button
          v-for="choice in question.choices"
          :key="choice"
          class="stereometry-preview__choice"
          type="button"
          :aria-pressed="choice === selected"
          :disabled="!ready || selected !== null"
          @click="select(choice)"
        >
          {{ choice }}
        </button>
      </div>
      <p class="stereometry-preview__progress">{{ index + 1 }} / {{ QUESTIONS.length }}</p>
    </EntranceCard>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { EntranceCard, usePlayerResult, usePlayerSound } from '@/features/play-session'
import { PREVIEW_QUESTIONS as QUESTIONS } from './questions'

const emit = defineEmits<{ restart: [] }>()
const SELECTION_MS = 450
const index = ref(0)
const question = computed(() => QUESTIONS[index.value]!)
const ready = ref(false)
const selected = ref<number | null>(null)
const finished = ref(false)
const playSound = usePlayerSound()
usePlayerResult(() => finished.value)

let timer: ReturnType<typeof setTimeout> | undefined

function select(choice: number) {
  if (!ready.value || selected.value !== null) return
  selected.value = choice
  playSound('select')
  timer = setTimeout(() => {
    selected.value = null
    if (index.value + 1 === QUESTIONS.length) finished.value = true
    else index.value++
  }, SELECTION_MS)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped lang="scss">
.stereometry-preview {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  width: max(min(94%, 420px), 64%);
  min-height: 100%;
  margin: 0 auto;
  text-align: center;
  font-family: var(--font-body);
  font-weight: 500;
  line-height: 1.3;

  &__card {
    --entrance-padding: max(28px, 8cqi) 7cqi;
    --entrance-radius: max(24px, 3.5cqi);

    margin-block: auto;
  }

  &__title {
    margin: 0;
    font: 700 max(20px, 4.9cqi) / 1.3 var(--font-display);
    letter-spacing: -0.025em;
  }

  &__hint,
  &__progress {
    color: var(--g-muted);
  }

  &__hint {
    margin: max(8px, 1.5cqi) 0 max(20px, 4.75cqi);
    font-size: max(16px, 2.8cqi);
  }

  &__progress {
    margin: max(22px, 4.75cqi) 0 0;
    font-size: max(14px, 2.5cqi);
  }

  &__choices {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: max(12px, 2.5cqi);
  }

  &__choice,
  &__restart {
    border: 2px solid var(--g-line);
    border-radius: max(16px, 2.5cqi);
    background: var(--g-surface);
    color: var(--g-text);
    font: 700 max(22px, 5cqi) / 1 var(--font-display);
    box-shadow: 0 max(4px, 0.58cqi) 0 #e8e5ee;
    min-height: max(68px, 12.75cqi);
    cursor: pointer;

    &:focus-visible {
      outline: 3px solid var(--g-focus);
      outline-offset: 3px;
    }

    &:disabled {
      cursor: default;
    }

    @media (hover: hover) {
      &:hover:enabled {
        border-color: #7292cc;
        background: var(--g-surface-hover);
      }
    }

    &:active,
    &[aria-pressed='true'] {
      border-color: #7292cc;
      background: #d8ebff;
      box-shadow: none;
    }
  }

  &__restart {
    min-height: 52px;
    margin: auto auto 12px;
    padding: 0 24px;
    background: var(--g-card-scrim);
    font-size: 16px;
  }
}
</style>
