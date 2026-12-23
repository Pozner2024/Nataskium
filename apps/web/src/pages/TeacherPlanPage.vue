<template>
  <div class="teacher-plan-page">
    <h1 class="teacher-plan-page__title">{{ t('teacher.plan.title') }}</h1>

    <section class="teacher-plan-page__card" :aria-labelledby="`${id}-current`">
      <span class="teacher-plan-page__badge">{{ t('teacher.plan.currentBadge') }}</span>
      <h2 :id="`${id}-current`" class="teacher-plan-page__plan-name">{{ t('teacher.plan.freeName') }}</h2>
      <p class="teacher-plan-page__desc">{{ t('teacher.plan.freeDesc') }}</p>

      <div class="teacher-plan-page__soon-box">
        <p class="teacher-plan-page__soon-title">{{ t('teacher.plan.manageTitle') }}</p>
        <p class="teacher-plan-page__soon-text">{{ t('teacher.plan.manageSoon') }}</p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { useI18n, useSeoMeta } from '#imports'

const { t } = useI18n()
const id = useId()

useSeoMeta({ title: () => t('teacher.plan.metaTitle'), robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-plan-page {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    gap: 20px;
  }

  @include desktop {
    padding-top: 12px;
    gap: 24px;
  }
}

.teacher-plan-page__title {
  @include section-title;
}

.teacher-plan-page__card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  max-width: 680px;
  padding: 20px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    padding: 24px;
  }

  @include desktop {
    padding: 28px;
  }
}

.teacher-plan-page__badge {
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-green) / 0.14);
  color: var(--color-green-dark);
  font-size: var(--text-s);
  font-weight: 700;
}

.teacher-plan-page__plan-name {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
}

.teacher-plan-page__desc {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
  line-height: 1.5;
}

.teacher-plan-page__soon-box {
  width: 100%;
  margin-top: 6px;
  padding: 16px;
  border: 1px dashed rgb(var(--rgb-blue) / 0.28);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.04);
}

.teacher-plan-page__soon-title {
  margin: 0 0 4px;
  font-size: var(--text-m);
  font-weight: 700;
}

.teacher-plan-page__soon-text {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}
</style>
