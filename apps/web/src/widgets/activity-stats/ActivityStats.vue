<template>
  <div class="activity-stats">
    <div v-if="status === 'loading'" class="activity-stats__loading">
      <p class="activity-stats__sr-only" role="status">{{ t('teacher.stats.loading') }}</p>
      <div class="activity-stats__skeleton-head" aria-hidden="true">
        <AppSkeleton width="120px" height="24px" radius="var(--radius-pill)" />
        <AppSkeleton width="82%" height="28px" radius="var(--radius-s)" />
        <AppSkeleton width="100%" height="36px" radius="var(--radius-s)" />
      </div>
      <div class="activity-stats__skeleton-grid" aria-hidden="true">
        <AppSkeleton height="84px" radius="var(--radius-l)" />
        <AppSkeleton height="84px" radius="var(--radius-l)" />
      </div>
      <AppSkeleton height="92px" radius="var(--radius-l)" aria-hidden="true" />
      <ul class="activity-stats__list" aria-hidden="true">
        <li v-for="n in SKELETON_ROWS" :key="n">
          <AppSkeleton height="118px" radius="var(--radius-l)" />
        </li>
      </ul>
    </div>

    <AppEmptyState
      v-else-if="status === 'notFound'"
      :title="t('teacher.stats.notFoundTitle')"
      :text="t('teacher.stats.notFoundText')"
    >
      <template #actions>
        <AppButton :to="localePath(TEACHER_PATHS.activities)">{{ t('teacher.stats.toActivities') }}</AppButton>
      </template>
    </AppEmptyState>

    <div v-else-if="status === 'error'" class="activity-stats__error-card">
      <p role="alert">{{ t('teacher.stats.loadError') }}</p>
      <button class="activity-stats__retry" type="button" @click="load()">{{ t('teacher.stats.retry') }}</button>
    </div>

    <template v-else-if="stats !== null">
      <div class="activity-stats__top">
        <header class="activity-stats__header">
          <span class="activity-stats__type">{{ t(`gameTypes.${stats.type}.name`) }}</span>
          <h1 class="activity-stats__title">{{ stats.title }}</h1>
          <p class="activity-stats__privacy">{{ t('teacher.stats.privacyNote') }}</p>
          <p v-if="stats.supported && stats.completions > 0" class="activity-stats__privacy">
            {{ t('teacher.stats.batchNote', { size: ACTIVITY_STATS_BATCH_SIZE }) }}
          </p>
        </header>

        <div v-if="stats.supported" class="activity-stats__actions">
          <button
            class="activity-stats__action-btn activity-stats__action-btn--refresh"
            type="button"
            :disabled="isRefreshing || isResetting"
            @click="load({ background: true })"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.3-5.65" />
              <path d="M20 4v5h-5" />
            </svg>
            <span>{{ isRefreshing ? t('teacher.stats.refreshing') : t('teacher.stats.refresh') }}</span>
          </button>

          <button
            class="activity-stats__action-btn activity-stats__action-btn--reset"
            type="button"
            :disabled="isResetting || isRefreshing"
            @click="isResetOpen = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14H6L5 6" />
            </svg>
            <span>{{ t('teacher.stats.reset') }}</span>
          </button>
        </div>
      </div>

      <AppEmptyState
        v-if="!stats.supported"
        :title="t('teacher.stats.unsupportedTitle')"
        :text="t('teacher.stats.unsupportedText')"
      >
        <template #actions>
          <AppButton :to="localePath(TEACHER_PATHS.activities)">{{ t('teacher.stats.toActivities') }}</AppButton>
        </template>
      </AppEmptyState>

      <template v-else>
        <p v-if="isRefreshFailed" class="activity-stats__alert" role="alert">
          {{ t('teacher.stats.loadError') }}
        </p>
        <p v-if="isResetFailed" class="activity-stats__alert" role="alert">
          {{ t('teacher.stats.resetError') }}
        </p>

        <AppEmptyState
          v-if="stats.completions === 0"
          :title="t('teacher.stats.pendingTitle')"
          :text="t('teacher.stats.pendingText', { size: ACTIVITY_STATS_BATCH_SIZE })"
        >
          <template #actions>
            <AppButton :to="localePath(TEACHER_PATHS.activities)">{{ t('teacher.stats.toActivities') }}</AppButton>
          </template>
        </AppEmptyState>

        <template v-else>
          <ActivityStatsSummary
            :completions="stats.completions"
            :average-percent="stats.averagePercent"
            :hardest-item="hardestItem"
          />

          <section class="activity-stats__questions" aria-labelledby="stats-questions-heading">
            <div class="activity-stats__section-head">
              <h2 id="stats-questions-heading" class="activity-stats__section-title">
                {{ t('teacher.stats.questionsHeading') }}
              </h2>
              <div class="activity-stats__sort" role="group" :aria-label="t('teacher.stats.sortLabel')">
                <button
                  class="activity-stats__sort-btn"
                  :class="{ 'activity-stats__sort-btn--active': sortMode === 'hardest' }"
                  type="button"
                  :aria-pressed="sortMode === 'hardest'"
                  @click="sortMode = 'hardest'"
                >
                  {{ t('teacher.stats.sortHardest') }}
                </button>
                <button
                  class="activity-stats__sort-btn"
                  :class="{ 'activity-stats__sort-btn--active': sortMode === 'order' }"
                  type="button"
                  :aria-pressed="sortMode === 'order'"
                  @click="sortMode = 'order'"
                >
                  {{ t('teacher.stats.sortOrder') }}
                </button>
              </div>
            </div>

            <ul class="activity-stats__list">
              <ActivityStatRow v-for="item in sortedItems" :key="item.index" :item="item" />
            </ul>
          </section>
        </template>
      </template>

      <AppConfirmDialog
        v-model:open="isResetOpen"
        danger
        :title="t('teacher.stats.resetDialog.title')"
        :text="t('teacher.stats.resetDialog.text')"
        :confirm-label="t('teacher.stats.resetDialog.confirm')"
        :cancel-label="t('teacher.stats.resetDialog.cancel')"
        @confirm="confirmReset"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ACTIVITY_STATS_BATCH_SIZE } from '@nataskium/shared/schemas'
import { ref, toRef } from 'vue'
import { useI18n, useLocalePath } from '#imports'
import { AppButton, AppConfirmDialog, AppEmptyState, AppSkeleton, TEACHER_PATHS } from '@/shared'
import ActivityStatRow from './components/ActivityStatRow.vue'
import ActivityStatsSummary from './components/ActivityStatsSummary.vue'
import { useActivityStats } from './useActivityStats'

const SKELETON_ROWS = 4

const props = defineProps<{
  activityId: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const isResetOpen = ref(false)

const {
  stats,
  status,
  sortMode,
  sortedItems,
  hardestItem,
  isRefreshing,
  isRefreshFailed,
  isResetting,
  isResetFailed,
  load,
  reset,
} = useActivityStats(toRef(props, 'activityId'))

async function confirmReset() {
  await reset()
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.activity-stats {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    gap: 20px;
  }
}

.activity-stats__loading {
  display: flex;
  flex-direction: column;
  gap: 12px;

  @include tablet {
    gap: 16px;
  }
}

.activity-stats__skeleton-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.activity-stats__skeleton-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;

  @include tablet {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }
}

.activity-stats__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.activity-stats__top {
  display: flex;
  flex-direction: column;
  gap: 14px;

  @include tablet {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px;
  }
}

.activity-stats__header {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.activity-stats__type {
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 700;
}

.activity-stats__title {
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;

  @include tablet {
    font-size: var(--text-3xl);
    line-height: 1.2;
  }

  @include desktop {
    font-size: var(--text-4xl);
  }
}

.activity-stats__privacy {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;

  @include tablet {
    max-width: 60ch;
  }
}

.activity-stats__actions {
  display: flex;
  gap: 8px;

  @include tablet {
    flex: none;
    gap: 10px;
    padding-top: 4px;
  }
}

.activity-stats__action-btn {
  display: inline-flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-m);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease;

  @include tablet {
    flex: none;
    padding: 0 16px;
  }

  svg {
    flex: none;
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.activity-stats__action-btn--refresh {
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }
}

// Тёмный текст на мягком оранжевом — контраст выше 8:1
.activity-stats__action-btn--reset {
  background: rgb(var(--rgb-orange) / 0.16);
  color: var(--color-text);

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-orange) / 0.24);
    }
  }
}

.activity-stats__alert {
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.4;
}

.activity-stats__error-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 20px;
  border-radius: var(--radius-l);
  @include card-surface;

  p {
    margin: 0;
    font-weight: 600;
  }
}

.activity-stats__retry {
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-m);
  background: var(--color-blue-action);
  color: var(--color-white);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.activity-stats__questions {
  display: flex;
  flex-direction: column;
  gap: 12px;

  @include tablet {
    gap: 14px;
  }
}

.activity-stats__section-head {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include tablet {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
}

.activity-stats__section-title {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;

  @include tablet {
    font-size: var(--text-xl);
  }
}

.activity-stats__sort {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.08);

  @include tablet {
    flex: none;
    min-width: 280px;
  }
}

.activity-stats__sort-btn {
  min-height: 38px;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--radius-s);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease, color 0.15s ease;

  @include tablet {
    padding: 6px 14px;
  }
}

.activity-stats__sort-btn--active {
  background: var(--color-white);
  color: var(--color-blue-dark);
  box-shadow: 0 2px 8px rgb(var(--rgb-night) / 0.08);
}

.activity-stats__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .activity-stats__action-btn,
  .activity-stats__sort-btn {
    transition: none;
  }
}
</style>
