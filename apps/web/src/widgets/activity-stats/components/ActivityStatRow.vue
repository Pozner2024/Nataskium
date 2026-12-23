<template>
  <li class="stat-row">
    <div class="stat-row__head">
      <div class="stat-row__tags">
        <span class="stat-row__num">{{ t('teacher.stats.itemNumber', { number: item.index + 1 }) }}</span>
        <span v-if="item.blockKind" class="stat-row__kind">{{ t(`gameTypes.${item.blockKind}.name`) }}</span>
      </div>
      <span class="stat-row__rate" :class="`stat-row__rate--${severity}`">
        {{ t('teacher.stats.errorRate', { percent: errorPercent }) }}
      </span>
    </div>

    <p class="stat-row__label">{{ item.label }}</p>
    <p v-if="item.sublabel" class="stat-row__sublabel">{{ item.sublabel }}</p>

    <div
      class="stat-row__track"
      role="progressbar"
      :aria-valuenow="errorPercent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="t('teacher.stats.errorRate', { percent: errorPercent })"
    >
      <div
        class="stat-row__fill"
        :class="`stat-row__fill--${severity}`"
        :style="{ width: `${errorPercent}%` }"
      />
    </div>

    <div class="stat-row__meta">
      <span>{{ t('teacher.stats.correctOf', { correct: item.correct, attempts: item.attempts }) }}</span>
      <span v-if="item.wrong > 0" class="stat-row__mistakes">
        {{ t('teacher.stats.mistakesCount', { count: item.wrong }) }}
      </span>
    </div>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ActivityStatItem } from '@/entities/quiz'

const HIGH_ERROR_RATE = 50
const MEDIUM_ERROR_RATE = 20

const props = defineProps<{
  item: ActivityStatItem
}>()

const { t } = useI18n()

const errorPercent = computed(() => props.item.errorRate ?? 0)

const severity = computed<'high' | 'medium' | 'low'>(() => {
  if (errorPercent.value >= HIGH_ERROR_RATE) return 'high'
  if (errorPercent.value >= MEDIUM_ERROR_RATE) return 'medium'
  return 'low'
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.stat-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    gap: 10px;
    padding: 16px 20px;
  }
}

.stat-row__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.stat-row__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.stat-row__num {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.stat-row__kind {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-text) / 0.06);
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
}

.stat-row__rate {
  flex: none;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  font-size: var(--text-s);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

// Тёмный текст на мягком оранжевом — контраст выше 8:1
.stat-row__rate--high {
  background: rgb(var(--rgb-orange) / 0.22);
  color: var(--color-text);
}

.stat-row__rate--medium {
  background: rgb(var(--rgb-blue) / 0.14);
  color: var(--color-blue-dark);
}

.stat-row__rate--low {
  background: rgb(var(--rgb-green) / 0.16);
  color: var(--color-green-dark);
}

.stat-row__label {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.stat-row__sublabel {
  margin: -4px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.stat-row__track {
  width: 100%;
  height: 8px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.1);

  @include tablet {
    height: 10px;
  }
}

.stat-row__fill {
  height: 100%;
  border-radius: var(--radius-pill);
  transition: width 0.25s ease;
}

.stat-row__fill--high {
  background: var(--color-orange);
}

.stat-row__fill--medium {
  background: var(--color-blue);
}

.stat-row__fill--low {
  background: var(--color-green);
}

.stat-row__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.stat-row__mistakes {
  color: var(--color-text);
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .stat-row__fill {
    transition: none;
  }
}
</style>
