<template>
  <main class="nature-of-light-preview">
    <EntranceCard
      class="nature-of-light-preview__card"
      :swap-key="index"
      items=".nature-of-light-preview__title, .nature-of-light-preview__hint, .nature-of-light-preview__choice, .nature-of-light-preview__pager"
      @landed="ready = true"
    >
      <h1 class="nature-of-light-preview__title" aria-live="polite">{{ question.title }}</h1>
      <p class="nature-of-light-preview__hint">Выберите 1 ответ</p>
      <div class="nature-of-light-preview__choices">
        <button
          v-for="choice in question.choices"
          :key="choice"
          class="nature-of-light-preview__choice"
          type="button"
          :aria-pressed="answers[index] === choice"
          :disabled="!ready"
          @click="select(choice)"
        >
          {{ choice }}
        </button>
      </div>
      <div class="nature-of-light-preview__pager">
        <button type="button" class="nature-of-light-preview__step" aria-label="Предыдущий вопрос" :disabled="index === 0" @click="index--">←</button>
        <span>{{ index + 1 }} / {{ QUESTIONS.length }}</span>
        <button type="button" class="nature-of-light-preview__step" aria-label="Следующий вопрос" :disabled="index === QUESTIONS.length - 1" @click="index++">→</button>
      </div>
    </EntranceCard>
    <button type="button" class="nature-of-light-preview__restart" @click="emit('restart')">Показать заставку ещё раз</button>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { EntranceCard, usePlayerSound } from '@/features/play-session'

const emit = defineEmits<{ restart: [] }>()
const QUESTIONS = [
  { title: 'Что раскладывает белый свет в спектр?', choices: ['Призма', 'Плоское зеркало', 'Оконное стекло', 'Матовый экран'] },
  { title: 'Какой цвет призма отклоняет сильнее всего?', choices: ['Красный', 'Жёлтый', 'Зелёный', 'Фиолетовый'] },
  { title: 'Что получится, если снова собрать все цвета спектра?', choices: ['Белый свет', 'Темнота', 'Красный свет', 'Синий свет'] },
  // Длинное задание: видно, как карточка ведёт себя, когда закрывает почти весь фон
  {
    title: 'Белый луч падает на плоское зеркало, затем проходит через призму, линзу и вторую такую же призму. Какие утверждения об этом опыте верны?',
    choices: [
      'Угол отражения от зеркала равен углу падения',
      'Призма отклоняет фиолетовый свет сильнее красного',
      'Призма окрашивает свет, которого в белом луче не было',
      'Линза сводит разошедшиеся цвета обратно',
      'После второй призмы луч снова белый',
      'Красный свет в стекле идёт медленнее фиолетового',
    ],
  },
]
const index = ref(0)
const question = computed(() => QUESTIONS[index.value]!)
const ready = ref(false)
const answers = ref<Record<number, string>>({})
const playSound = usePlayerSound()

function select(choice: string) {
  answers.value[index.value] = choice
  playSound('select')
}
</script>

<style scoped lang="scss">
.nature-of-light-preview {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: min(100%, 640px);
  min-height: 100%;
  margin: 0 auto;
  font-family: var(--font-body);

  &__card {
    margin-top: auto;
  }

  &__title {
    margin: 0;
    font: 700 var(--text-xl) / 1.3 var(--font-display);
  }

  &__hint {
    margin: 10px 0 20px;
    color: var(--g-muted);
    font-size: var(--text-m);
  }

  &__choices {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }

  &__choice,
  &__restart {
    min-height: 60px;
    padding: 12px 10px;
    border: 1.5px solid var(--g-line);
    border-radius: var(--radius-m);
    background: var(--g-surface);
    color: var(--g-text);
    font: 700 var(--text-m) / 1.2 var(--font-body);
    cursor: pointer;

    &:focus-visible {
      outline: 3px solid var(--g-focus);
      outline-offset: 3px;
    }

    @media (hover: hover) {
      &:hover:enabled {
        background: var(--g-surface-hover);
      }
    }

    &[aria-pressed='true'] {
      border-color: var(--g-accent);
      background: var(--g-accent-soft);
    }
  }

  &__pager {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
    margin-top: 18px;
    color: var(--g-muted);
    font-size: var(--text-m);
  }

  &__step {
    width: 44px;
    height: 44px;
    border: 1.5px solid var(--g-line);
    border-radius: 50%;
    background: var(--g-surface);
    color: var(--g-text);
    font-size: var(--text-l);
    cursor: pointer;

    &:disabled {
      opacity: 0.35;
      cursor: default;
    }

    &:focus-visible {
      outline: 3px solid var(--g-focus);
      outline-offset: 3px;
    }
  }

  &__restart {
    min-height: 48px;
    margin: 0 auto auto;
    padding: 0 24px;
    background: var(--g-card-scrim);
  }
}
</style>
