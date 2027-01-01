<template>
  <div v-if="themeKey && themeFrame" class="intro-preview-page__theme">
    <IntroTheme ref="themePreview" :theme-key="themeKey" :state="themeState" />
  </div>
  <IntroPlayer
    v-else
    v-slot="{ playSound }"
    :key="showResult ? `result-${runKey}` : runKey"
    v-bind="isChalkboard ? { muted } : {}"
    :src="videoSrc"
    :intro="!showResult"
    :intro-theme="themeKey"
    :skippable="isInteractivePreview"
    :total-stops="isStereometry ? STEREOMETRY_PREVIEW_STOPS : 1"
    :style="{ '--header-height': '0px' }"
    :type-label="intro.typeLabel"
    :title="previewTitle"
    :hint="intro.hint"
    start-label="Начать"
    skip-label="Пропустить заставку"
    enter-fullscreen-label="На весь экран"
    exit-fullscreen-label="Выйти из полноэкранного режима"
    scroll-down-label="Прокрутить вниз"
    unmute-label="Включить звук"
    mute-label="Выключить звук"
    :rules="isInteractivePreview ? QUIZ_RULES : []"
    :rules-label="isInteractivePreview ? 'Как играть' : ''"
    :rules-close-label="isInteractivePreview ? 'Понятно' : ''"
    @update:muted="muted = $event"
  >
    <IntroResultPreview v-if="showResult" :title="previewTitle" @restart="restartFromResult" />
    <StereometryPreview v-else-if="isStereometry" @restart="runKey++" />
    <MechanicsPreview v-else-if="themeKey === 'mechanics'" @restart="runKey++" />
    <NatureOfLightPreview v-else-if="themeKey === 'nature-of-light'" @restart="runKey++" />
    <main
      v-else-if="isInteractivePreview"
      class="intro-preview-page intro-preview-page--universe"
      :class="{
        'intro-preview-page--cosmos': themeKey === 'universe',
        'intro-preview-page--matrix': isMatrix || isCube || isCrystals || isBeyondThePage,
        'intro-preview-page--sands': isSands,
        'intro-preview-page--butterfly': isButterfly,
        'intro-preview-page--sunny-desk': isSunnyDesk,
        'intro-preview-page--blossom': isBlossom,
        'intro-preview-page--knowledge-engine': isKnowledgeEngine,
        'intro-preview-page--chalkboard': isChalkboard,
      }"
    >
      <EntranceCard items=".intro-preview-page__universe-question, .intro-preview-page__universe-option">
        <section class="intro-preview-page__universe-card" aria-labelledby="universe-question">
          <p id="universe-question" class="intro-preview-page__universe-question">
            {{ previewQuiz.question }}
          </p>
          <div class="intro-preview-page__universe-options" role="group" aria-label="Варианты ответа">
            <button
              v-for="(option, index) in previewQuiz.options"
              :key="option"
              type="button"
              class="intro-preview-page__universe-option"
              :class="{
                'intro-preview-page__universe-option--correct': selectedUniverseAnswer !== null && index === previewQuiz.correct,
                'intro-preview-page__universe-option--wrong': selectedUniverseAnswer === index && index !== previewQuiz.correct,
              }"
              :aria-pressed="selectedUniverseAnswer === index"
              :disabled="answerLocked"
              @click="chooseUniverseAnswer(index, playSound)"
            >
              {{ option }}
            </button>
          </div>
          <p v-if="selectedUniverseAnswer !== null" class="intro-preview-page__universe-feedback" role="status">
            {{ selectedUniverseAnswer === previewQuiz.correct ? 'Верно!' : 'Пока неверно.' }} Правильный ответ: {{ previewQuiz.options[previewQuiz.correct] }}.
          </p>
        </section>
      </EntranceCard>
      <button type="button" class="intro-preview-page__restart" @click="restartUniversePreview">Ещё раз</button>
    </main>
    <main v-else class="intro-preview-page">
      <div class="intro-preview-page__banner">
        <h1 class="intro-preview-page__title">Математика цивилизаций</h1>
        <p class="intro-preview-page__subtitle">{{ intro.hint }}</p>
      </div>
      <ul class="intro-preview-page__cards">
        <li v-for="(card, index) in CARDS" :key="card" class="intro-preview-page__card">
          <span class="intro-preview-page__badge" :class="`intro-preview-page__badge--${BADGES[index % BADGES.length]}`">
            {{ LETTERS[index] }}
          </span>
          {{ card }}
        </li>
      </ul>
      <button type="button" class="intro-preview-page__restart" @click="runKey++">Ещё раз</button>
    </main>
  </IntroPlayer>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute, useSeoMeta } from '#imports'
import { EntranceCard } from '@/features/play-session'
import { IntroPlayer } from '@/widgets/intro-player'
import { IntroResultPreview } from '@/widgets/intro-result-preview'
import { MechanicsPreview } from '@/widgets/mechanics-preview'
import { NatureOfLightPreview } from '@/widgets/nature-of-light-preview'
import { StereometryPreview, STEREOMETRY_PREVIEW_STOPS } from '@/widgets/stereometry-preview'
import { IntroTheme, type GameSoundName, type IntroThemeKey } from '@/entities/intro-theme'

const { theme = null } = defineProps<{ theme?: IntroThemeKey | null }>()

useSeoMeta({ robots: 'noindex, nofollow' })

const TITLES: Record<string, string> = { stereometry: 'Геометрия куба', mechanics: 'Законы механики', 'nature-of-light': 'Свет и его законы' }
const CARDS = ['VII', '19', 'XIII', '2', 'XX', '9']
const BADGES = ['blue', 'green', 'orange', 'graphite']
const LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е']
const QUIZ_RULES = ['Выберите один вариант ответа. После выбора появится обратная связь.']
const UNIVERSE_QUIZ = {
  question: 'Какая планета самая большая в Солнечной системе?',
  options: ['Земля', 'Юпитер', 'Марс', 'Венера'],
  correct: 1,
}
const CUBE_QUIZ = {
  question: 'Чему равен объём куба с ребром 3 см?',
  options: ['9 см³', '18 см³', '27 см³', '36 см³'],
  correct: 2,
}
const SANDS_QUIZ = {
  question: 'Какое из этих сооружений построили раньше остальных?',
  options: ['Парфенон', 'Пирамида Хеопса', 'Колизей', 'Лондонский Тауэр'],
  correct: 1,
}
const CRYSTALS_QUIZ = {
  question: 'Какую форму имеют кристаллы алюмокалиевых квасцов?',
  options: ['Куб', 'Призма', 'Октаэдр', 'Тетраэдр'],
  correct: 2,
}
const BEYOND_THE_PAGE_QUIZ = {
  question: 'Which word means “a strong desire to learn”?',
  options: ['Patience', 'Curiosity', 'Kindness', 'Courage'],
  correct: 1,
}
const SUNNY_DESK_QUIZ = {
  question: 'Какое озеро самое глубокое в мире?',
  options: ['Виктория', 'Байкал', 'Верхнее', 'Танганьика'],
  correct: 1,
}
const BLOSSOM_QUIZ = {
  question: 'Как называется часть цветка, в которой созревает пыльца?',
  options: ['Пестик', 'Тычинка', 'Чашелистик', 'Цветоножка'],
  correct: 1,
}
const KNOWLEDGE_ENGINE_QUIZ = {
  question: 'На сколько градусов повернётся минутная стрелка за 15 минут?',
  options: ['45°', '90°', '120°', '180°'],
  correct: 1,
}
const CHALKBOARD_QUIZ = {
  question: 'Как называется искусство складывать фигуры из бумаги?',
  options: ['Коллаж', 'Мозаика', 'Оригами', 'Гравюра'],
  correct: 2,
}
const BUTTERFLY_QUIZ = {
  question: 'К какому отряду относятся бабочки?',
  options: ['Жесткокрылые', 'Чешуекрылые', 'Перепончатокрылые', 'Двукрылые'],
  correct: 1,
}
const MATRIX_QUIZ = {
  question: 'Как записать число 10 в двоичной системе счисления?',
  options: ['1001', '1010', '1100', '1110'],
  correct: 1,
}

const INTROS = {
  quiz: { typeLabel: 'Викторина', hint: 'Выберите правильный ответ' },
  match: { typeLabel: 'Сопоставить', hint: 'Перетащите каждое ключевое слово к его определению' },
}

const route = useRoute()
const runKey = ref(0)
const resultDismissed = ref(false)
const clientReady = ref(false)
// Сцены без интро начинают работу с игровым кадром; запускаем это только после гидрации.
const showResult = computed(() => clientReady.value && route.query.result === '1' && !resultDismissed.value)

function restartFromResult() {
  resultDismissed.value = true
  runKey.value++
}

const muted = ref(false)

// Только локальные пути из безопасных символов: схемы, хосты и выход из папки отбрасываются
const SAFE_SRC = /^\/intro\/[\w.-]+(\/[\w.-]+)*$/

function isAllowedSrc(value: string): boolean {
  return SAFE_SRC.test(value) && !value.includes('..')
}

// Тема кодом: ?theme=<ключ> — в проигрывателе со стартовым экраном (неизвестный ключ — тема по умолчанию).
// Только сцена: ?frame=logo — кадр с собранным лого, ?frame=intro — интро сразу после загрузки (повтор — перезагрузить)
const themeKey = computed(() => theme ?? (typeof route.query.theme === 'string' ? route.query.theme : null))
const isStereometry = computed(() => themeKey.value === 'stereometry')
const isCube = computed(() => themeKey.value === 'cube')
const isBeyondThePage = computed(() => themeKey.value === 'beyond-the-page')
const isButterfly = computed(() => themeKey.value === 'butterfly')
const isSunnyDesk = computed(() => themeKey.value === 'sunny-desk')
const isKnowledgeEngine = computed(() => themeKey.value === 'knowledge-engine')
const isChalkboard = computed(() => themeKey.value === 'chalkboard')
const isBlossom = computed(() => themeKey.value === 'blossom')
const isMatrix = computed(() => themeKey.value === 'matrix')
const isSands = computed(() => themeKey.value === 'sands-of-time')
const isCrystals = computed(() => themeKey.value === 'crystallization')
const isInteractivePreview = computed(() => themeKey.value === 'universe' || isCrystals.value || isSands.value || isMatrix.value || isCube.value || isBeyondThePage.value || isButterfly.value || isSunnyDesk.value || isBlossom.value || isKnowledgeEngine.value || isChalkboard.value)
const previewQuiz = computed(() => {
  if (isBeyondThePage.value) return BEYOND_THE_PAGE_QUIZ
  if (isButterfly.value) return BUTTERFLY_QUIZ
  if (isSunnyDesk.value) return SUNNY_DESK_QUIZ
  if (isBlossom.value) return BLOSSOM_QUIZ
  if (isKnowledgeEngine.value) return KNOWLEDGE_ENGINE_QUIZ
  if (isChalkboard.value) return CHALKBOARD_QUIZ
  if (isCrystals.value) return CRYSTALS_QUIZ
  if (isSands.value) return SANDS_QUIZ
  if (isCube.value) return CUBE_QUIZ
  return isMatrix.value ? MATRIX_QUIZ : UNIVERSE_QUIZ
})
const previewTitle = computed(() => {
  if (isBeyondThePage.value) return 'Английские слова'
  if (isButterfly.value) return 'Бабочки'
  if (isSunnyDesk.value) return 'Озёра мира'
  if (isBlossom.value) return 'Растения'
  if (isKnowledgeEngine.value) return 'Стрелки часов'
  if (isChalkboard.value) return 'Фигуры из бумаги'
  if (isCrystals.value) return 'Рост кристаллов'
  if (isSands.value) return 'Чудеса архитектуры'
  if (isCube.value) return 'Объём куба'
  if (isMatrix.value) return 'Двоичная система счисления'
  if (themeKey.value === 'universe') return 'Солнечная система'
  return TITLES[themeKey.value ?? ''] ?? 'Математика цивилизаций'
})
const intro = computed(() => (!isStereometry.value && !isChalkboard.value && route.query.type === 'match' ? INTROS.match : INTROS.quiz))
const themeFrame = computed(() => route.query.frame === 'logo' || route.query.frame === 'intro')
const themeState = computed(() => (route.query.frame === 'logo' ? 'assembled' : 'clean'))
const themePreview = useTemplateRef<InstanceType<typeof IntroTheme>>('themePreview')
const selectedUniverseAnswer = ref<number | null>(null)
// В демо один вопрос, поэтому эффекты колёс и звёзд можно повторить другим ответом.
const answerLocked = computed(() => !isKnowledgeEngine.value && !isChalkboard.value && selectedUniverseAnswer.value !== null)

function chooseUniverseAnswer(index: number, playSound: (name: GameSoundName) => void): void {
  if (answerLocked.value) return
  if (themeKey.value === 'universe' || isMatrix.value || isBeyondThePage.value || isSands.value || isButterfly.value || isSunnyDesk.value || isBlossom.value || isKnowledgeEngine.value || isChalkboard.value) playSound('select')
  selectedUniverseAnswer.value = index
  if (themeKey.value === 'universe' || isMatrix.value || isBeyondThePage.value || isButterfly.value || isSunnyDesk.value || isBlossom.value || isKnowledgeEngine.value || isChalkboard.value) playSound(index === previewQuiz.value.correct ? 'correct' : 'wrong')
}

function restartUniversePreview(): void {
  selectedUniverseAnswer.value = null
  runKey.value++
}

onMounted(() => {
  clientReady.value = true
  if (route.query.frame === 'intro') themePreview.value?.play()
})

const videoSrc = computed(() => {
  const raw = route.query.src
  return typeof raw === 'string' && isAllowedSrc(raw) ? raw : null
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.intro-preview-page__theme {
  position: relative;
  height: 100dvh;
}

.intro-preview-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 24px;
  padding: 16px 12px 24px;

  &__banner {
    padding: 22px 20px;
    border: 3px solid var(--color-blue-light);
    border-radius: var(--radius-xl);
    background: var(--color-night);
    box-shadow:
      0 7px 0 rgb(0 0 0 / 0.5),
      0 0 36px rgb(var(--rgb-blue) / 0.4);
    text-align: center;
  }

  &__title {
    margin: 0;
    color: var(--color-white);
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 700;
    line-height: 1.22;
  }

  &__subtitle {
    margin: 10px 0 0;
    color: var(--color-white);
    font-family: var(--font-body);
    font-size: var(--text-m);
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 120px;
    padding: 14px;
    border-radius: var(--radius-l);
    background: var(--color-white);
    color: var(--color-text);
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 700;
    box-shadow: 0 7px 0 rgb(0 0 0 / 0.45);
  }

  &__badge {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    border-radius: var(--radius-m);
    color: var(--color-text);
    font-size: var(--text-xl);

    &--blue {
      background: var(--color-blue-light);
    }

    &--green {
      background: var(--color-green-light);
    }

    &--orange {
      background: var(--color-orange-light);
    }

    &--graphite {
      background: var(--color-graphite);
      color: var(--color-white);
    }
  }

  &__restart {
    align-self: center;
    min-width: 44px;
    min-height: 48px;
    padding: 0 28px;
    border: 3px solid var(--color-blue-light);
    border-radius: var(--radius-l);
    background: var(--color-night);
    color: var(--color-white);
    font-family: var(--font-body);
    font-size: var(--text-m);
    font-weight: 700;
    cursor: pointer;

    &:focus-visible {
      outline: 4px solid var(--color-white);
      outline-offset: 3px;
    }
  }
}

.intro-preview-page--universe {
  justify-content: center;
  gap: 20px;
  padding: 16px 12px 88px;
}

.intro-preview-page__universe-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border: 2px solid var(--color-blue-light);
  border-radius: var(--radius-l);
  background: var(--color-night);
  color: var(--color-white);
  box-shadow: 0 8px 26px rgb(0 0 0 / 0.28);
}

.intro-preview-page__universe-question {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.35;
}

.intro-preview-page__universe-options {
  display: grid;
  gap: 10px;
}

.intro-preview-page__universe-option {
  min-height: 48px;
  padding: 10px 14px;
  border: 1px solid rgb(var(--rgb-white) / 0.35);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-white) / 0.1);
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: var(--text-m);
  text-align: left;
  cursor: pointer;

  &:focus-visible {
    outline: 3px solid var(--color-white);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: default;
  }

  &--correct {
    border-color: var(--color-green-light);
    background: rgb(var(--rgb-green) / 0.28);
  }

  &--wrong {
    border-color: var(--color-orange);
    background: rgb(var(--rgb-orange) / 0.22);
  }
}

.intro-preview-page__universe-feedback {
  margin: 0;
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: var(--text-m);
  font-weight: 600;
}

.intro-preview-page--chalkboard,
.intro-preview-page--cosmos {
  width: 100%;
  max-width: 840px;
  margin-inline: auto;

  .intro-preview-page__universe-card {
    padding: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  .intro-preview-page__universe-question {
    text-align: center;
    text-wrap: balance;
    color: var(--g-text);
    font-size: var(--text-xl);

    @include desktop {
      font-size: var(--text-3xl);
    }
  }

  .intro-preview-page__universe-options {
    @include tablet {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .intro-preview-page__universe-option {
    min-height: 54px;
    text-align: center;
    color: var(--g-text);

    &:not(.intro-preview-page__universe-option--correct, .intro-preview-page__universe-option--wrong) {
      border-color: var(--g-line);
      background: var(--g-surface);
    }
    @include desktop {
      min-height: 66px;
      font-size: var(--text-xl);
    }
  }

  .intro-preview-page__restart {
    border: 1px solid var(--g-line);
    background: var(--g-card-scrim);
    color: var(--g-text);
  }
}

.intro-preview-page--chalkboard {
  padding-block: 16px;
  text-align: center;

  .intro-preview-page__universe-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .intro-preview-page__universe-option {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .intro-preview-page__universe-option:enabled,
  .intro-preview-page__restart {
    &:hover {
      border-color: var(--g-accent);
      background: var(--g-surface-hover);
    }

    &:active {
      background: var(--g-accent-soft);
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .intro-preview-page__restart {
      transition: opacity 0.2s ease;
    }

    &:has(.entrance-card--entering) .intro-preview-page__restart {
      opacity: 0;
    }
  }
}

.intro-preview-page--sands {
  width: 70%;
  min-height: 100%;
  margin: auto;
  padding: 16px 0;
  text-align: center;

  @include tablet {
    width: 56%;
  }

  .intro-preview-page__universe-card {
    padding: 0;
    border: none;
    background: transparent;
    box-shadow: none;
  }

  .intro-preview-page__universe-question {
    text-wrap: balance;
    text-shadow: 0 1px 5px #031329;

    @include desktop {
      font-size: var(--text-4xl);
    }
  }

  .intro-preview-page__universe-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .intro-preview-page__universe-option {
    min-height: 64px;
    padding: 8px;
    overflow-wrap: anywhere;
    text-align: center;

    @include desktop {
      font-size: var(--text-xl);
    }
  }

  .intro-preview-page__universe-option:not(:disabled),
  .intro-preview-page__restart {
    border: 1px solid var(--g-line);
    background: var(--g-surface);

    &:hover {
      background: var(--g-surface-hover);
    }
  }
}

.intro-preview-page--butterfly,
.intro-preview-page--sunny-desk,
.intro-preview-page--blossom {
  // На телефоне карточка внизу: над ней видны бабочки, вершина горы или цветы
  justify-content: flex-end;
  padding-bottom: 24px;

  @include tablet-or-phone-landscape {
    justify-content: center;
    width: 56%;
    margin-inline: auto;
  }

  .intro-preview-page__universe-card {
    padding: 14px 4px 0;
    border: none;
    background: transparent;
    color: var(--g-text);
    box-shadow: none;
  }

  .intro-preview-page__universe-option {
    border-color: var(--g-line);
    background: var(--g-surface);
    color: var(--g-text);
    overflow-wrap: anywhere;

    &--correct {
      border-color: var(--g-ok);
      background: var(--g-ok-soft);
    }

    &--wrong {
      border-color: var(--g-bad);
      background: var(--g-bad-soft);
    }
  }

  .intro-preview-page__universe-feedback {
    color: var(--g-text);
  }

  .intro-preview-page__restart {
    border: 1px solid var(--g-line);
    background: var(--g-surface);
    color: var(--g-text);
  }
}

.intro-preview-page--knowledge-engine {
  padding-block: 16px;
  text-align: center;

  @include tablet-or-phone-landscape {
    width: 76%;
    margin-inline: auto;
  }

  @include desktop {
    width: 66%;
  }

  .intro-preview-page__universe-card {
    padding: 0;
    border: none;
    background: transparent;
    color: var(--g-text);
    box-shadow: none;
  }

  .intro-preview-page__universe-question {
    font-size: var(--text-xl);
    text-wrap: balance;

    @include desktop {
      font-size: var(--text-4xl);
    }
  }

  .intro-preview-page__universe-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .intro-preview-page__universe-option {
    min-height: 80px;
    font-size: var(--text-2xl);
    font-weight: 600;
    text-align: center;

    @include phone-landscape {
      min-height: 48px;
    }
  }

  .intro-preview-page__universe-option:not([aria-pressed='true']):not(.intro-preview-page__universe-option--correct),
  .intro-preview-page__restart {
    border: 1px solid var(--g-line);
    background: var(--g-surface);
    color: var(--g-text);

    &:hover {
      border-color: var(--g-accent);
      background: var(--g-surface-hover);
    }

    &:active {
      background: var(--g-accent-soft);
    }
  }
}

.intro-preview-page--matrix {
  .intro-preview-page__universe-card {
    border-color: transparent;
    background: var(--g-card-scrim);
  }

  .intro-preview-page__restart {
    border-color: var(--g-line);
    background: var(--g-card-scrim);
  }
}
</style>
