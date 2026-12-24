<template>
  <span class="activity-thumbnail">
    <span class="activity-thumbnail__body" :class="`activity-thumbnail__body--${kind}`">
      <template v-if="thumbnail.type === 'quiz'">
        <img
          v-if="thumbnail.imageUrl && !isImageBroken"
          class="activity-thumbnail__image"
          :src="thumbnail.imageUrl"
          alt=""
          loading="lazy"
          @error="isImageBroken = true"
        >
        <span class="activity-thumbnail__text">{{ thumbnail.text }}</span>
        <span class="activity-thumbnail__options">
          <span v-for="(option, position) in thumbnail.options" :key="position" class="activity-thumbnail__option">{{ option.text }}</span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'truefalse'">
        <span class="activity-thumbnail__text">{{ thumbnail.statement }}</span>
        <span class="activity-thumbnail__options">
          <span class="activity-thumbnail__option activity-thumbnail__option--yes">{{ t('library.thumbnail.yes') }}</span>
          <span class="activity-thumbnail__option activity-thumbnail__option--no">{{ t('library.thumbnail.no') }}</span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'matching'">
        <!-- Слова не показываются: их связь с определениями — ответ (ADR-0013) -->
        <span class="activity-thumbnail__terms">
          <span v-for="position in thumbnail.definitions.length" :key="position" class="activity-thumbnail__term" />
        </span>
        <span v-for="(definition, position) in thumbnail.definitions" :key="position" class="activity-thumbnail__definition">
          {{ definition }}
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'fillblanks'">
        <!-- Ответы в миниатюру не приходят и не выводятся: только сегменты текста, пустые пропуски и заглушки банка слов -->
        <span class="activity-thumbnail__passage">
          <template v-for="(segment, position) in thumbnail.segments" :key="position">
            <template v-if="segment">{{ segment }}</template>
            <span v-if="position < thumbnail.segments.length - 1" class="activity-thumbnail__blank" />
          </template>
        </span>
        <span class="activity-thumbnail__bank">
          <span v-for="position in Math.min(thumbnail.blankCount, MAX_PREVIEW_BANK_CHIPS)" :key="position" class="activity-thumbnail__word" />
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'groupsort'">
        <!-- Карточки в миниатюру не приходят: только заглушка текущей карточки и названия групп -->
        <span class="activity-thumbnail__sort-card" />
        <span class="activity-thumbnail__options">
          <span v-for="(groupName, position) in thumbnail.groups" :key="position" class="activity-thumbnail__option">
            {{ groupName }}
          </span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'anagram'">
        <span v-if="thumbnail.hint" class="activity-thumbnail__text">{{ thumbnail.hint }}</span>
        <span class="activity-thumbnail__letters">
          <span v-for="(letter, position) in thumbnail.letters" :key="position" class="activity-thumbnail__letter">
            {{ letter }}
          </span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'flippairs'">
        <span class="activity-thumbnail__flip-grid">
          <span v-for="(card, position) in thumbnail.cards" :key="`open-${position}`" class="activity-thumbnail__flip-card">
            <img
              v-if="card.imageUrl && !brokenFlipImages[position]"
              class="activity-thumbnail__flip-img"
              :src="card.imageUrl"
              alt=""
              loading="lazy"
              @error="brokenFlipImages[position] = true"
            >
            <span v-if="card.text" class="activity-thumbnail__flip-text">{{ card.text }}</span>
          </span>
          <span
            v-for="position in Math.max(0, FLIP_PREVIEW_SLOTS - thumbnail.cards.length)"
            :key="`back-${position}`"
            class="activity-thumbnail__flip-card activity-thumbnail__flip-card--back"
          />
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'puzzle'">
        <img
          v-if="thumbnail.imageUrl && !isImageBroken"
          class="activity-thumbnail__image"
          :src="thumbnail.imageUrl"
          alt=""
          loading="lazy"
          @error="isImageBroken = true"
        >
        <span v-else class="activity-thumbnail__text">{{ t('gameTypes.puzzle.name') }}</span>
      </template>

      <template v-else-if="thumbnail.type === 'crossword'">
        <span class="activity-thumbnail__crossword">
          <span class="activity-thumbnail__crossword-grid">
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--on" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--accent" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--on" />
            <i class="activity-thumbnail__cw-cell" />
            <i class="activity-thumbnail__cw-cell" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--on" />
            <i class="activity-thumbnail__cw-cell" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--on" />
            <i class="activity-thumbnail__cw-cell" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--accent" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--on" />
            <i class="activity-thumbnail__cw-cell activity-thumbnail__cw-cell--accent" />
          </span>
          <span class="activity-thumbnail__crossword-clue">{{ thumbnail.clue }}</span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'wordsearch'">
        <span class="activity-thumbnail__wordsearch">
          <span
            class="activity-thumbnail__ws-grid"
            :style="{ gridTemplateColumns: `repeat(${thumbnail.previewRows[0]?.length ?? 4}, 1fr)` }"
          >
            <template v-for="(row, rowIndex) in thumbnail.previewRows" :key="rowIndex">
              <span
                v-for="(letter, colIndex) in row"
                :key="`${rowIndex}-${colIndex}`"
                class="activity-thumbnail__ws-cell"
                :class="{ 'activity-thumbnail__ws-cell--accent': rowIndex === 1 && colIndex < 3 }"
              >
                {{ letter }}
              </span>
            </template>
          </span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'rankorder'">
        <!-- Карточки в миниатюру не приходят: порядок карточек и есть ответ -->
        <span class="activity-thumbnail__rankorder">
          <span v-if="thumbnail.prompt" class="activity-thumbnail__text">{{ thumbnail.prompt }}</span>
          <span v-if="thumbnail.startLabel" class="activity-thumbnail__rank-label">{{ thumbnail.startLabel }}</span>
          <span class="activity-thumbnail__rank-slots">
            <span
              v-for="position in Math.min(thumbnail.itemCount, MAX_PREVIEW_RANK_SLOTS)"
              :key="position"
              class="activity-thumbnail__rank-slot"
            >
              <span class="activity-thumbnail__rank-num">{{ position }}</span>
              <span class="activity-thumbnail__rank-bar" />
            </span>
          </span>
          <span v-if="thumbnail.endLabel" class="activity-thumbnail__rank-label">{{ thumbnail.endLabel }}</span>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'shortanswer'">
        <img
          v-if="thumbnail.imageUrl && !isImageBroken"
          class="activity-thumbnail__image"
          :src="thumbnail.imageUrl"
          alt=""
          loading="lazy"
          @error="isImageBroken = true"
        >
        <span class="activity-thumbnail__text">{{ thumbnail.text }}</span>
        <span class="activity-thumbnail__shortanswer-input">
          <span class="activity-thumbnail__shortanswer-cursor" />
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'missingletters'">
        <img
          v-if="thumbnail.imageUrl && !isImageBroken"
          class="activity-thumbnail__image"
          :src="thumbnail.imageUrl"
          alt=""
          loading="lazy"
          @error="isImageBroken = true"
        >
        <span v-if="thumbnail.hint" class="activity-thumbnail__text">{{ thumbnail.hint }}</span>
        <span
          :class="
            thumbnail.format === 'words'
              ? 'activity-thumbnail__ml-word'
              : 'activity-thumbnail__passage'
          "
        >
          <template v-for="(segment, position) in thumbnail.segments" :key="position">
            <template v-if="segment">{{ segment }}</template>
            <span v-if="position < thumbnail.segments.length - 1" class="activity-thumbnail__ml-gap" />
          </template>
        </span>
      </template>

      <template v-else-if="thumbnail.type === 'combo'">
        <span class="activity-thumbnail__combo">
          <span class="activity-thumbnail__combo-badges">
            <span v-for="blockKind in thumbnail.blockKinds" :key="blockKind" class="activity-thumbnail__combo-badge">
              {{ t(`gameTypes.${blockKind}.name`) }}
            </span>
          </span>
          <span v-if="thumbnail.previewText" class="activity-thumbnail__text">{{ thumbnail.previewText }}</span>
        </span>
      </template>
    </span>
  </span>
</template>

<script setup lang="ts">
import type { LibraryThumbnail } from '@nataskium/shared/schemas'
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { assertNever } from '@/shared'

// Рамку визуального стиля (IntroThemePreview) надевает виджет: сущности друг друга не импортируют
const props = defineProps<{
  thumbnail: LibraryThumbnail
}>()

const { t } = useI18n()

const MAX_PREVIEW_BANK_CHIPS = 3
const FLIP_PREVIEW_SLOTS = 4
const MAX_PREVIEW_RANK_SLOTS = 3
const isImageBroken = ref(false)
const brokenFlipImages = ref<Record<number, boolean>>({})

watch(
  () => props.thumbnail,
  () => {
    isImageBroken.value = false
    brokenFlipImages.value = {}
  },
)

const kind = computed(() => {
  switch (props.thumbnail.type) {
    case 'quiz':
    case 'truefalse':
    case 'matching':
    case 'fillblanks':
    case 'groupsort':
    case 'anagram':
    case 'flippairs':
    case 'crossword':
    case 'wordsearch':
    case 'rankorder':
    case 'shortanswer':
    case 'missingletters':
    case 'puzzle':
    case 'combo':
      return props.thumbnail.type
    default:
      return assertNever(props.thumbnail)
  }
})
</script>

<style scoped lang="scss">
// Превью задания для библиотеки и «Моих заданий».
// Размеры — от ширины карточки (cqw): одна миниатюра и во всю ширину плитки, и в узкой колонке списка.
// cqw считаются от контейнера-предка, поэтому контейнер — внешний элемент, а раскладка с отступами — внутренний
$text-size: 7cqw;
$option-size: 5.5cqw;
$gap: 4cqw;
$radius: 2cqw;

.activity-thumbnail {
  container-type: inline-size;
  display: flex;
  flex: 1;
  min-height: 0;
}

.activity-thumbnail__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: $gap;
  min-width: 0;
  min-height: 0;
  color: var(--preview-text);
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.activity-thumbnail__image {
  flex: 1;
  min-height: 0;
  width: 100%;
  object-fit: contain;
}

.activity-thumbnail__text {
  display: -webkit-box;
  overflow: hidden;
  font-size: $text-size;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.activity-thumbnail__body--truefalse {
  justify-content: center;
  gap: 8cqw;
}

.activity-thumbnail__body--truefalse .activity-thumbnail__text {
  flex: none;
  text-align: center;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

.activity-thumbnail__options {
  display: grid;
  flex: 1;
  grid-template-columns: 1fr 1fr;
  gap: $gap;
  min-height: 0;
}

.activity-thumbnail__body--truefalse .activity-thumbnail__options {
  flex: none;
  gap: 5cqw;
}

.activity-thumbnail__body--truefalse .activity-thumbnail__option {
  min-height: 18cqw;
  padding: 2.5cqw 4cqw;
  border-radius: 4cqw;
  font-size: 6cqw;
  font-weight: 700;
}

%plate {
  overflow: hidden;
  border: 1px solid var(--preview-line);
  border-radius: $radius;
  background: var(--preview-surface);
}

.activity-thumbnail__option {
  @extend %plate;

  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 $radius;
  font-size: $option-size;
  text-align: center;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.activity-thumbnail__option--yes {
  border-color: rgb(var(--rgb-green) / 0.65);
  background: rgb(var(--rgb-green) / 0.16);
}

.activity-thumbnail__option--no {
  border-color: rgb(var(--rgb-orange) / 0.75);
  background: rgb(var(--rgb-orange) / 0.18);
}

.activity-thumbnail__terms {
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, 1fr);
  gap: $gap;
}

.activity-thumbnail__term {
  @extend %plate;

  height: 9cqw;
}

.activity-thumbnail__definition {
  display: -webkit-box;
  flex: none;
  overflow: hidden;
  padding-bottom: 1cqw;
  border-bottom: 1px solid var(--preview-line);
  font-size: $option-size;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.activity-thumbnail__passage {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  font-size: $text-size;
  line-height: 1.45;
}

.activity-thumbnail__blank {
  @extend %plate;

  display: inline-block;
  width: 14cqw;
  height: 6.5cqw;
  margin-inline: 1cqw;
  vertical-align: -1cqw;
}

.activity-thumbnail__bank {
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, 1fr);
  gap: $gap;
}

.activity-thumbnail__word {
  @extend %plate;

  height: 8cqw;
}

.activity-thumbnail__sort-card {
  @extend %plate;

  flex: none;
  width: 64%;
  height: 12cqw;
  margin-inline: auto;
}

.activity-thumbnail__letters {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2.5cqw;
  margin-top: auto;
}

.activity-thumbnail__letter {
  @extend %plate;

  display: grid;
  place-items: center;
  width: 11cqw;
  height: 11cqw;
  font-family: var(--font-display);
  font-size: $option-size;
}

.activity-thumbnail__flip-grid {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 3cqw;
  min-height: 0;
}

.activity-thumbnail__flip-card {
  @extend %plate;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.5cqw;
  min-width: 0;
  min-height: 0;
  padding: 2cqw;
  overflow: hidden;
  text-align: center;
}

.activity-thumbnail__flip-card--back {
  background: var(--preview-accent);
  opacity: 0.45;
}

.activity-thumbnail__flip-img {
  flex: 1;
  min-height: 0;
  max-width: 100%;
  border-radius: 1.5cqw;
  object-fit: cover;
}

.activity-thumbnail__flip-text {
  display: -webkit-box;
  overflow: hidden;
  font-size: 5cqw;
  line-height: 1.15;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.activity-thumbnail__crossword {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5cqw;
  width: 100%;
  height: 100%;
}

.activity-thumbnail__crossword-grid {
  display: grid;
  grid-template-columns: repeat(4, 9cqw);
  gap: 1.6cqw;
}

.activity-thumbnail__cw-cell {
  display: block;
  width: 9cqw;
  height: 9cqw;
  border-radius: 1.5cqw;

  &--on {
    border: 1px solid rgb(var(--rgb-blue) / 0.45);
    background: var(--color-white);
  }

  &--accent {
    border: 1px solid var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.18);
  }
}

.activity-thumbnail__crossword-clue {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: $option-size;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
}

.activity-thumbnail__wordsearch {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.activity-thumbnail__ws-grid {
  display: grid;
  gap: 1.6cqw;
}

.activity-thumbnail__ws-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 9.5cqw;
  height: 9.5cqw;
  border: 1px solid rgb(var(--rgb-night) / 0.14);
  border-radius: 1.8cqw;
  background: var(--color-white);
  color: var(--color-night);
  font-family: var(--font-display);
  font-size: 5cqw;
  font-weight: 700;
  line-height: 1;

  &--accent {
    border-color: var(--color-green);
    background: rgb(var(--rgb-green) / 0.22);
  }
}

.activity-thumbnail__rankorder {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 2.5cqw;
  min-height: 0;
}

.activity-thumbnail__rank-label {
  overflow: hidden;
  color: var(--preview-muted, var(--preview-text));
  font-size: 4.5cqw;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0.78;
}

.activity-thumbnail__rank-slots {
  display: flex;
  flex-direction: column;
  gap: 2cqw;
}

.activity-thumbnail__rank-slot {
  @extend %plate;

  display: flex;
  align-items: center;
  gap: 3cqw;
  height: 8.5cqw;
  padding: 0 3cqw;
}

.activity-thumbnail__rank-num {
  flex: none;
  color: var(--preview-accent);
  font-family: var(--font-display);
  font-size: 4.8cqw;
  font-weight: 700;
  line-height: 1;
}

.activity-thumbnail__rank-bar {
  flex: 1;
  height: 2.4cqw;
  border-radius: 999px;
  background: var(--preview-line);
}

.activity-thumbnail__shortanswer-input {
  @extend %plate;

  display: flex;
  align-items: center;
  width: 100%;
  height: 11cqw;
  padding: 0 3.5cqw;
  border: 1.5px dashed var(--preview-accent);
}

.activity-thumbnail__shortanswer-cursor {
  width: 1.4cqw;
  height: 5.5cqw;
  border-radius: 999px;
  background: var(--preview-accent);
}

.activity-thumbnail__ml-word {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1cqw;
  font-family: var(--font-display);
  font-size: 8.5cqw;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}

.activity-thumbnail__ml-gap {
  @extend %plate;

  display: inline-block;
  width: 7.5cqw;
  height: 7.5cqw;
  margin-inline: 0.8cqw;
  border: 1.5px dashed var(--preview-accent);
  vertical-align: -1.4cqw;
}

.activity-thumbnail__combo {
  display: flex;
  flex-direction: column;
  gap: 3cqw;
  width: 100%;
}

.activity-thumbnail__combo-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 2cqw;
}

.activity-thumbnail__combo-badge {
  @extend %plate;

  padding: 1.2cqw 2.8cqw;
  font-size: 4cqw;
  font-weight: 700;
  line-height: 1.2;
}
</style>
