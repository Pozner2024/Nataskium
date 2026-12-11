<template>
  <div v-if="store.result" class="group-sort-result" :class="{ 'group-sort-result--with-review': store.review !== null }">
    <div class="group-sort-result__summary">
      <h1 ref="heading" class="group-sort-result__title" tabindex="-1">
        {{ t('groupSortPlay.result.finished', { title: store.title }) }}
      </h1>
      <p v-if="store.timedOut" class="group-sort-result__note">{{ t('groupSortPlay.result.timedOutNote') }}</p>
      <p class="group-sort-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <p v-if="store.result.grade !== null" class="group-sort-result__grade">{{ t('play.grade', { grade: formatGradeLabel(store.result.grade, t) }) }}</p>
      <p class="group-sort-result__stat">
        {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
      </p>
      <p v-if="store.timer.mode === 'stopwatch' && store.elapsedSeconds !== null" class="group-sort-result__stat">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="group-sort-result__again" type="button" :disabled="store.busy" @click="store.load()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.review" class="group-sort-result__review">
      <h2 class="group-sort-result__review-title">{{ t('groupSortPlay.result.reviewTitle') }}</h2>
      <ul class="group-sort-result__list">
        <li
          v-for="(entry, index) in store.review"
          :key="index"
          class="group-sort-result__item"
          :class="entry.correct ? 'group-sort-result__item--ok' : 'group-sort-result__item--wrong'"
        >
          <div class="group-sort-result__item-head">
            <span class="group-sort-result__mark" aria-hidden="true">{{ entry.correct ? '✓' : '✗' }}</span>
            <p class="group-sort-result__card-text">{{ entry.item }}</p>
          </div>
          <p class="group-sort-result__detail">
            {{
              chosenGroupName(index) === null
                ? t('groupSortPlay.result.skipped')
                : t('groupSortPlay.result.yourAnswer', { group: chosenGroupName(index) })
            }}
          </p>
          <p v-if="!entry.correct" class="group-sort-result__detail group-sort-result__detail--right">
            {{ t('groupSortPlay.result.rightAnswer', { group: store.groups[entry.correctGroupIndex] ?? '' }) }}
          </p>
        </li>
      </ul>
    </div>
    <p v-else class="group-sort-result__hidden">{{ t('groupSortPlay.result.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, formatGradeLabel } from '@/shared'
import { useGroupSortPlayStore } from '../store'

const { t } = useI18n()
const store = useGroupSortPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

function chosenGroupName(index: number): string | null {
  const groupIndex = store.assignments[index] ?? null
  if (groupIndex === null) return null
  return store.groups[groupIndex] ?? null
}

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.group-sort-result {
  display: flex;
  flex-direction: column;
  padding-top: 8px;
  color: var(--g-text);

  @include tablet {
    padding: 8px 0 12px;
  }

  &--with-review {
    @include desktop {
      display: grid;
      grid-template-columns: 300px minmax(0, 1fr);
      gap: 32px;
      align-items: start;
    }
  }
}

.group-sort-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;

  @include tablet {
    width: 100%;
    max-width: 520px;
    margin: 0 auto 8px;
  }

  .group-sort-result--with-review & {
    @include desktop {
      position: sticky;
      top: 16px;
      max-width: none;
      margin: 0;
      padding: 24px 16px;
      border-radius: 20px;
      background: var(--g-surface);
      box-shadow: inset 0 0 0 1px var(--g-divider);
    }
  }
}

.group-sort-result__title {
  margin: 0;
  border-radius: 8px;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.group-sort-result__note {
  margin: 12px 0 0;
  color: var(--g-muted);
  font-size: 17px;
  font-weight: 500;
  line-height: 1.4;
}

.group-sort-result__percent {
  margin: 12px 0 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: 68px;
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;

  @include tablet {
    font-size: 60px;
  }
}

.group-sort-result__grade {
  margin: 16px 0 0;
  padding: 10px 24px;
  border-radius: 999px;
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
}

.group-sort-result__stat {
  margin: 14px 0 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.35;

  & + & {
    margin-top: 4px;
    color: var(--g-muted);
  }
}

.group-sort-result__again {
  @include play-action;

  min-height: 60px;
  margin-top: 28px;
  font-size: 20px;

  &:disabled {
    cursor: progress;
  }
}

.group-sort-result__hidden {
  margin: 16px 0 0;
  color: var(--g-muted);
  font-size: 16px;
  line-height: 1.4;
  text-align: center;
}

.group-sort-result__review-title {
  margin: 32px 0 12px;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;

  @include desktop {
    margin-top: 0;
  }
}

.group-sort-result__list {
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

.group-sort-result__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 2px solid var(--g-divider);
  border-radius: 16px;
  background: var(--g-surface);
}

.group-sort-result__item--ok {
  border-color: var(--g-ok);
  background: var(--g-ok-soft);
}

.group-sort-result__item--wrong {
  border-color: var(--g-bad);
  background: var(--g-bad-soft);
}

.group-sort-result__item-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.group-sort-result__mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--g-ok);
  color: var(--color-white);
  font-size: 14px;
  font-weight: 700;
  line-height: 1;

  .group-sort-result__item--wrong & {
    background: var(--g-bad);
  }
}

.group-sort-result__card-text {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.group-sort-result__detail {
  margin: 0;
  color: var(--g-muted);
  font-size: 15px;
  line-height: 1.35;
}

.group-sort-result__detail--right {
  color: var(--g-text);
  font-weight: 600;
}
</style>
