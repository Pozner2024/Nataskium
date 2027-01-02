<template>
  <div v-if="store.result" class="missing-letters-result">
    <div class="missing-letters-result__summary">
      <h1 ref="heading" class="missing-letters-result__title" tabindex="-1">
        {{ t('missingLettersPlay.finished', { title: store.title }) }}
      </h1>
      <p v-if="store.timedOut" class="missing-letters-result__note">
        {{ t('missingLettersPlay.timedOutNote') }}
      </p>
      <p class="missing-letters-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <PlayResultGrade :result="store.result" class="missing-letters-result__grade" />
      <p class="missing-letters-result__stat">
        {{
          t('missingLettersPlay.correctGapsOf', {
            correct: store.result.correctCount,
            total: store.result.totalCount,
          })
        }}
      </p>
      <p v-if="store.timer.mode === 'stopwatch' && store.elapsedSeconds !== null" class="missing-letters-result__stat">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="missing-letters-result__again" type="button" :disabled="store.busy" @click="store.start()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.wordReview" class="missing-letters-result__review">
      <h2 class="missing-letters-result__review-title">{{ t('missingLettersPlay.reviewTitle') }}</h2>
      <ol class="missing-letters-result__list">
        <li
          v-for="(item, index) in store.wordReview"
          :key="index"
          class="missing-letters-result__row"
          :class="
            item.results.every(Boolean)
              ? 'missing-letters-result__row--correct'
              : 'missing-letters-result__row--wrong'
          "
        >
          <p class="missing-letters-result__word">
            <span class="missing-letters-result__num">{{ index + 1 }}.</span>
            <template v-for="(segment, segIdx) in item.segments" :key="segIdx">
              <template v-if="segment">{{ segment }}</template>
              <span
                v-if="segIdx < item.segments.length - 1"
                class="missing-letters-result__gap"
                :class="
                  item.results[segIdx]
                    ? 'missing-letters-result__gap--correct'
                    : 'missing-letters-result__gap--wrong'
                "
              >
                <span v-if="!item.results[segIdx] && item.studentAnswers[segIdx]" class="missing-letters-result__wrong-text">
                  {{ item.studentAnswers[segIdx] }}
                </span>
                <span>{{ item.correctAnswers[segIdx] }}</span>
              </span>
            </template>
          </p>
          <p v-if="item.hint" class="missing-letters-result__hint">{{ item.hint }}</p>
        </li>
      </ol>
    </div>

    <div v-else-if="store.textReview" class="missing-letters-result__review">
      <h2 class="missing-letters-result__review-title">{{ t('missingLettersPlay.reviewTitle') }}</h2>
      <div class="missing-letters-result__passage">
        <template v-for="(segment, segIdx) in store.textSegments" :key="segIdx">
          <span class="missing-letters-result__passage-text">{{ segment }}</span>
          <span
            v-if="segIdx < store.textSegments.length - 1"
            class="missing-letters-result__gap"
            :class="
              store.textReview.results[segIdx]
                ? 'missing-letters-result__gap--correct'
                : 'missing-letters-result__gap--wrong'
            "
          >
            <span
              v-if="!store.textReview.results[segIdx] && store.textAnswers[segIdx]?.trim()"
              class="missing-letters-result__wrong-text"
            >
              {{ store.textAnswers[segIdx] }}
            </span>
            <span>{{ store.textReview.correctAnswers[segIdx] }}</span>
          </span>
        </template>
      </div>
    </div>

    <p v-else class="missing-letters-result__hidden">{{ t('missingLettersPlay.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, PlayResultGrade } from '@/shared'
import { useMissingLettersPlayStore } from '../store'

const { t } = useI18n()
const store = useMissingLettersPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.missing-letters-result {
  display: flex;
  flex-direction: column;
  margin-block: auto;
  padding-top: 8px;
  color: var(--g-text);
}

.missing-letters-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.missing-letters-result__title {
  margin: 0;
  border-radius: var(--radius-xs);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.missing-letters-result__note {
  margin: 12px 0 0;
  color: var(--g-muted);
  font-size: var(--text-l);
  font-weight: 500;
  line-height: 1.4;
}

.missing-letters-result__percent {
  margin: 12px 0 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-7xl);
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}

.missing-letters-result__grade {
  margin: 16px 0 0;
  padding: 8px 20px;
  border-radius: var(--radius-pill);
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.missing-letters-result__stat {
  margin: 12px 0 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.35;

  & + & {
    margin-top: 4px;
    color: var(--g-muted);
  }
}

.missing-letters-result__again {
  @include play-action;

  margin-top: 20px;
}

.missing-letters-result__review {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 24px;
}

.missing-letters-result__review-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.missing-letters-result__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}

.missing-letters-result__row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--radius-m);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-bad);
  }
}

.missing-letters-result__word {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.5;
  overflow-wrap: anywhere;

  @include desktop {
    font-size: var(--text-2xl);
  }
}

.missing-letters-result__num {
  margin-right: 6px;
  color: var(--g-muted);
  font-family: var(--font-body);
  font-size: var(--text-m);
}

.missing-letters-result__hint {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.missing-letters-result__passage {
  padding: 18px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  font-size: var(--text-l);
  line-height: 1.9;
  overflow-wrap: anywhere;

  @include tablet {
    padding: 22px 26px;
    font-size: var(--text-xl);
  }

  @include desktop {
    padding: 26px 32px;
    font-size: var(--text-2xl);
    line-height: 2;
  }
}

.missing-letters-result__passage-text {
  white-space: pre-wrap;
}

.missing-letters-result__gap {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  margin-inline: 1px;
  padding: 1px 6px;
  border-radius: var(--radius-xs);
  font-weight: 700;

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-bad);
  }
}

.missing-letters-result__wrong-text {
  text-decoration: line-through;
  opacity: 0.65;
  font-size: 0.9em;
}

.missing-letters-result__hidden {
  margin: 20px 0 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  text-align: center;
}
</style>
