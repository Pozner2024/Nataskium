<template>
  <main class="mechanics-preview">
    <EntranceCard
      class="mechanics-preview__card"
      :swap-key="index"
      items=".mechanics-preview__title, .mechanics-preview__hint, .mechanics-preview__choice, .mechanics-preview__pager"
      @landed="ready = true"
    >
      <h1 class="mechanics-preview__title" aria-live="polite">{{ question.title }}</h1>
      <p class="mechanics-preview__hint">Выберите 1 ответ</p>
      <div class="mechanics-preview__choices">
        <button
          v-for="choice in question.choices"
          :key="choice"
          class="mechanics-preview__choice"
          type="button"
          :aria-pressed="answers[index] === choice"
          :disabled="!ready"
          @click="select(choice)"
        >
          {{ choice }}
        </button>
      </div>
      <div class="mechanics-preview__pager">
        <button type="button" class="mechanics-preview__step" aria-label="Предыдущий вопрос" :disabled="index === 0" @click="index--">←</button>
        <span>{{ index + 1 }} / {{ QUESTIONS.length }}</span>
        <button type="button" class="mechanics-preview__step" aria-label="Следующий вопрос" :disabled="index === QUESTIONS.length - 1" @click="index++">→</button>
      </div>
    </EntranceCard>
    <button type="button" class="mechanics-preview__restart" @click="emit('restart')">Показать заставку ещё раз</button>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { EntranceCard, usePlayerSound } from '@/features/play-session'

const emit = defineEmits<{ restart: [] }>()
const QUESTIONS = [
  { title: 'Что сохраняется при столкновении шаров в маятнике Ньютона?', choices: ['Импульс', 'Высота', 'Время', 'Сила тяжести'] },
  { title: 'Что заставляет шар катиться вниз по наклонной плоскости?', choices: ['Сила тяжести', 'Магнит', 'Трение', 'Инерция'] },
  { title: 'Что даёт рычаг?', choices: ['Выигрыш в силе', 'Выигрыш в работе', 'Рост массы', 'Рост энергии'] },
  // Длинное задание: видно, как карточка ведёт себя, когда закрывает почти всю сцену
  {
    title: 'Стальной шар скатился по наклонной плоскости, ударил по рычагу и привёл в движение маятник Ньютона. Какие утверждения верно описывают превращения энергии в этой цепочке?',
    choices: [
      'Потенциальная энергия шара переходит в кинетическую энергию движения и вращения',
      'При каждом ударе небольшая часть энергии превращается в тепло и звук',
      'Полная энергия шаров маятника растёт после каждого столкновения',
      'Рычаг передаёт движение, но не создаёт энергию сам',
      'Крайний шар поднимается тем выше, чем быстрее он начал движение',
      'Без внешнего толчка маятник качался бы вечно',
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
.mechanics-preview {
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
