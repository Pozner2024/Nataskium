<template>
  <section class="how-it-works" aria-labelledby="how-it-works-title" data-pcb>
    <PcbGlow />
    <div class="how-it-works__inner">
      <h2 id="how-it-works-title" class="how-it-works__title">{{ t('home.howItWorks.title') }}</h2>

      <div class="how-it-works__grid">
        <div class="how-it-works__nat how-it-works__nat--students">
          <NatStudents compact />
        </div>

        <article class="how-it-works__role how-it-works__role--teachers">
          <h3 class="how-it-works__role-title how-it-works__role-title--blue">{{ t('home.howItWorks.teachersTitle') }}</h3>
          <p class="how-it-works__text">
            {{ t('home.howItWorks.teachersText') }}
          </p>
        </article>

        <article class="how-it-works__role how-it-works__role--students">
          <h3 class="how-it-works__role-title how-it-works__role-title--green">{{ t('home.howItWorks.studentsTitle') }}</h3>
          <p class="how-it-works__text">
            {{ t('home.howItWorks.studentsText') }}
          </p>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import { defineAsyncComponent } from 'vue'
import { PcbGlow } from '@/shared'
import { NAT_SCENE_LOADERS } from '@/shared/nat'

const NatStudents = defineAsyncComponent(NAT_SCENE_LOADERS.students)

const { t } = useI18n()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.how-it-works {
  @include section;

  // Наезд на 1px на секцию выше: при дробной высоте той секции иначе проступает щель с фоном страницы
  margin-top: -1px;
  @include board-zones(radial-gradient(ellipse 60% 68% at 0% 45%, #000 0%, transparent 100%));

  background: var(--color-white);
}

.how-it-works__inner {
  @include container;

  display: flex;
  flex-direction: column;
  gap: inherit;
}

.how-it-works__title {
  @include section-title;
}

.how-it-works__grid {
  display: flex;
  flex-direction: column;
  gap: 24px;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }

  @include desktop {
    gap: 32px;
  }
}

.how-it-works__role {
  @include tablet {
    @include card-surface;

    padding: 24px;
    border-radius: var(--radius-l);
  }

  @include desktop {
    padding: 32px;
  }
}

.how-it-works__role--teachers {
  order: 1;
}

.how-it-works__role--students {
  order: 3;
}

.how-it-works__nat {
  --nat-unit: 0.34px;

  order: 2;
  display: flex;
  justify-content: center;
  margin-bottom: -8px;

  @include tablet {
    --nat-unit: 0.44px;

    grid-column: 1 / -1;
    order: 0;
    margin: 0;
  }

  @include desktop {
    --nat-unit: 0.52px;
  }
}

.how-it-works__nat--students {
  margin-top: 6px;

  @include tablet {
    margin-top: 0;
  }
}

.how-it-works__role-title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 10px;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.25;

  @include tablet {
    align-items: flex-start;
    margin-bottom: 12px;
    font-size: var(--text-xl);
  }

  &::before {
    content: '';
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--role-color);

    @include tablet {
      margin-top: 7px;
    }
  }
}

.how-it-works__role-title--blue {
  --role-color: var(--color-blue);
}

.how-it-works__role-title--green {
  --role-color: var(--color-green);
}

.how-it-works__text {
  @include body-text;

  @include desktop {
    font-size: var(--text-l);
    line-height: 1.55;
  }
}
</style>
