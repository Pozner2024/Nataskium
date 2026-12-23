<template>
  <section class="stats-summary" :aria-label="t('teacher.stats.summaryAria')">
    <div class="stats-summary__row">
      <div class="stats-summary__card">
        <span class="stats-summary__label">{{ t('teacher.stats.completions') }}</span>
        <strong class="stats-summary__value">{{ completions }}</strong>
      </div>
      <div class="stats-summary__card">
        <span class="stats-summary__label">{{ t('teacher.stats.averagePercent') }}</span>
        <strong class="stats-summary__value">
          {{ averagePercent === null ? '—' : `${averagePercent}%` }}
        </strong>
      </div>
    </div>

    <div
      class="stats-summary__card stats-summary__card--wide"
      :class="hardestItem ? 'stats-summary__card--hardest' : 'stats-summary__card--perfect'"
    >
      <div class="stats-summary__hardest-head">
        <span class="stats-summary__label">
          {{ hardestItem ? t('teacher.stats.hardestQuestion') : t('teacher.stats.noErrorsTitle') }}
        </span>
        <span
          v-if="hardestItem"
          class="stats-summary__badge stats-summary__badge--warn"
        >
          {{ t('teacher.stats.errorRate', { percent: hardestItem.errorRate }) }}
        </span>
        <span
          v-else
          class="stats-summary__badge stats-summary__badge--ok"
        >
          0%
        </span>
      </div>

      <p v-if="hardestItem" class="stats-summary__hardest-text">
        <span class="stats-summary__hardest-num">{{ t('teacher.stats.itemNumber', { number: hardestItem.index + 1 }) }}</span>
        {{ hardestItem.label }}
      </p>
      <p v-else class="stats-summary__perfect-text">
        {{ t('teacher.stats.noErrorsText') }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import type { ActivityStatItem } from '@/entities/quiz'

defineProps<{
  completions: number
  averagePercent: number | null
  hardestItem: ActivityStatItem | null
}>()

const { t } = useI18n()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.stats-summary {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(0, 1.8fr);
    gap: 14px;
  }
}

.stats-summary__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;

  @include tablet {
    display: contents;
  }
}

.stats-summary__card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    justify-content: space-between;
    padding: 18px 20px;
  }
}

.stats-summary__card--hardest {
  border-color: rgb(var(--rgb-orange) / 0.34);
  background: rgb(var(--rgb-orange) / 0.08);
}

.stats-summary__card--perfect {
  border-color: rgb(var(--rgb-green) / 0.32);
  background: rgb(var(--rgb-green) / 0.08);
}

.stats-summary__label {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.3;
}

.stats-summary__value {
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-3xl);
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;

  @include tablet {
    font-size: var(--text-4xl);
  }
}

.stats-summary__hardest-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.stats-summary__badge {
  flex: none;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  font-size: var(--text-s);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

// Тёмный текст на мягком оранжевом — контраст выше 8:1
.stats-summary__badge--warn {
  background: rgb(var(--rgb-orange) / 0.24);
  color: var(--color-text);
}

.stats-summary__badge--ok {
  background: rgb(var(--rgb-green) / 0.2);
  color: var(--color-green-dark);
}

.stats-summary__hardest-text,
.stats-summary__perfect-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.stats-summary__hardest-num {
  margin-right: 6px;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
</style>
