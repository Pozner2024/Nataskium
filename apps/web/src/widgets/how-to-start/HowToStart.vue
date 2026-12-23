<template>
  <section class="how-to-start" aria-labelledby="how-to-start-title" data-pcb>
    <PcbGlow />
    <div class="how-to-start__fade" aria-hidden="true" />
    <div class="how-to-start__inner">
      <div class="how-to-start__head">
        <h2 id="how-to-start-title" class="how-to-start__title">{{ t('home.howToStart.title') }}</h2>
        <span class="how-to-start__badge">{{ t('home.howToStart.badge') }}</span>
      </div>

      <div class="how-to-start__sheet">
        <div class="how-to-start__torn-edge" aria-hidden="true" />
        <span class="how-to-start__tape how-to-start__tape--left" aria-hidden="true" />
        <span class="how-to-start__tape how-to-start__tape--right" aria-hidden="true" />

        <ol class="how-to-start__steps">
          <li
            v-for="step in LINEAR_STEPS"
            :key="step.key"
            class="how-to-start__step"
            :class="`how-to-start__step--${step.tone}`"
          >
            <span class="how-to-start__num" aria-hidden="true">{{ step.number }}</span>
            <h3 class="how-to-start__step-title">{{ t(`home.howToStart.steps.${step.key}.title`) }}</h3>
            <div class="how-to-start__art-box">
              <img
                class="how-to-start__drawing"
                :src="step.image"
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
              >
              <svg
                v-if="step.number < LINEAR_STEPS.length"
                class="how-to-start__arrow how-to-start__arrow--right"
                viewBox="0 0 26 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 10.4c7-.5 14-.4 20 0M17.5 5.5 23 10.4l-5.2 4.8"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
            <p class="how-to-start__step-desc">{{ t(`home.howToStart.steps.${step.key}.description`) }}</p>
            <svg class="how-to-start__arrow how-to-start__arrow--down" viewBox="0 0 20 26" fill="none" aria-hidden="true">
              <path
                d="M10.2 2c-.4 7-.3 13.5 0 20M5.2 17.2 10.2 23l5-5.6"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </li>

          <li class="how-to-start__step how-to-start__step--blue how-to-start__step--share">
            <div class="how-to-start__share-head">
              <span class="how-to-start__num" aria-hidden="true">5</span>
              <h3 class="how-to-start__step-title">{{ t('home.howToStart.steps.share.title') }}</h3>
            </div>

            <div class="how-to-start__share-body">
              <svg class="how-to-start__fork" viewBox="0 0 54 240" fill="none" aria-hidden="true">
                <path
                  class="how-to-start__fork-students"
                  d="M3 108c15-18 29-38 45-60M39 50 49 47 47 57.5"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  class="how-to-start__fork-library"
                  d="M3 132c15 18 29 38 45 60M47 182.5 49 193 39 190"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>

              <ul class="how-to-start__branches">
                <li class="how-to-start__branch">
                  <strong class="how-to-start__branch-title">
                    {{ t('home.howToStart.steps.share.studentsTitle') }}
                  </strong>
                  <img
                    class="how-to-start__branch-img"
                    :src="stepStudentsImage"
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                  >
                  <p class="how-to-start__step-desc">
                    {{ t('home.howToStart.steps.share.studentsDescription') }}
                  </p>
                </li>

                <li class="how-to-start__branch how-to-start__branch--library">
                  <strong class="how-to-start__branch-title">
                    {{ t('home.howToStart.steps.share.libraryTitle') }}
                  </strong>
                  <img
                    class="how-to-start__branch-img how-to-start__branch-img--globe"
                    :src="stepLibraryImage"
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                  >
                  <p class="how-to-start__step-desc">
                    {{ t('home.howToStart.steps.share.libraryDescription') }}
                  </p>
                </li>
              </ul>
            </div>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import { PcbGlow } from '@/shared'
import stepTopicImage from './images/step-topic.webp'
import stepTemplateImage from './images/step-template.webp'
import stepContentImage from './images/step-content.webp'
import stepSettingsImage from './images/step-settings.webp'
import stepStudentsImage from './images/step-students.webp'
import stepLibraryImage from './images/step-library.webp'

type StepTone = 'blue' | 'green' | 'orange'

interface LinearStep {
  key: 'topic' | 'template' | 'content' | 'settings'
  number: number
  tone: StepTone
  image: string
}

const LINEAR_STEPS: readonly LinearStep[] = [
  { key: 'topic', number: 1, tone: 'green', image: stepTopicImage },
  { key: 'template', number: 2, tone: 'blue', image: stepTemplateImage },
  { key: 'content', number: 3, tone: 'orange', image: stepContentImage },
  { key: 'settings', number: 4, tone: 'green', image: stepSettingsImage },
]

const { t } = useI18n()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.how-to-start {
  @include section;

  @include board-zones(
    radial-gradient(ellipse 68% 52% at 0% 20%, #000 0%, transparent 100%),
    radial-gradient(ellipse 68% 52% at 100% 85%, #000 0%, transparent 100%)
  );

  background: var(--color-white);
}

.how-to-start__fade {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent 88%, var(--color-white) 100%);
}

.how-to-start__inner {
  @include container;

  display: flex;
  flex-direction: column;
  gap: 24px;
}

.how-to-start__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;

  @include tablet {
    gap: 10px 16px;
  }
}

.how-to-start__title {
  @include section-title;

  scroll-margin-top: calc(var(--header-height) + var(--gutter));
}

.how-to-start__badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  border: 1px solid rgb(var(--rgb-orange) / 0.3);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.2;

  @include tablet {
    padding: 6px 14px;
  }
}

.how-to-start__sheet {
  position: relative;
  margin: 4px 6px 6px 12px;
  padding: 28px 18px 26px 32px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.28);
  border-left: 0;
  border-radius: 3px 16px 18px 4px;
  background-color: var(--color-white);
  background-image:
    linear-gradient(to right, rgb(var(--rgb-blue) / 0.11) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(var(--rgb-blue) / 0.11) 1px, transparent 1px);
  background-size: 22px 22px;
  background-position: 8px 6px;
  box-shadow:
    0 12px 28px rgb(var(--rgb-blue) / 0.1),
    0 2px 8px rgb(var(--rgb-night) / 0.05),
    5px 6px 0 -1px #f4f7fe,
    5px 6px 0 0.5px rgb(var(--rgb-blue) / 0.22);

  @include tablet {
    margin: 4px 10px 12px 14px;
    padding: 32px 28px 28px 44px;
    background-size: 24px 24px;
    background-position: 10px 6px;
    box-shadow:
      0 16px 36px rgb(var(--rgb-blue) / 0.1),
      0 3px 10px rgb(var(--rgb-night) / 0.05),
      6px 7px 0 -1px #f4f7fe,
      6px 7px 0 0.5px rgb(var(--rgb-blue) / 0.22),
      12px 13px 0 -1px rgb(var(--rgb-blue) / 0.12),
      12px 13px 0 0.5px rgb(var(--rgb-blue) / 0.14);
  }

  @include desktop {
    margin: 4px 12px 14px 14px;
    padding: 34px 32px 30px 48px;
    transform: rotate(-0.45deg);
  }
}

.how-to-start__torn-edge {
  position: absolute;
  top: -1.5px;
  bottom: -1.5px;
  left: -15px;
  width: 30px;
  pointer-events: none;
  background-repeat: repeat-y;
  background-size: 30px 34px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='34' height='38' viewBox='0 0 34 38' fill='none'%3E%3Cpath d='M18 0H34V38H18L13 33L19 29L11 26L14 19L19 18L10 13L15 8L19 6L15 2Z' fill='%23fff'/%3E%3Cpath d='M18 0L15 2L19 6L15 8L10 13L19 18L14 19L11 26L19 29L13 33L18 38' stroke='%238aa3dc' stroke-width='1.35' stroke-linecap='round' stroke-linejoin='round'/%3E%3Crect x='19.5' y='12.5' width='8.5' height='9' rx='2.2' fill='%23edf2fe' stroke='%238aa3dc' stroke-width='1.2'/%3E%3C/svg%3E");

  @include tablet {
    left: -17px;
    width: 34px;
    background-size: 34px 38px;
  }
}

.how-to-start__tape {
  position: absolute;
  top: -10px;
  width: 74px;
  height: 20px;
  pointer-events: none;
  clip-path: polygon(
    3% 0%,
    97% 0%,
    100% 18%,
    97% 36%,
    100% 56%,
    97% 78%,
    100% 100%,
    3% 100%,
    0% 82%,
    3% 62%,
    0% 42%,
    3% 20%
  );

  @include tablet {
    width: 96px;
    height: 24px;
  }
}

.how-to-start__tape--left {
  left: 24px;
  transform: rotate(-10deg);
  background: linear-gradient(
    90deg,
    rgb(var(--rgb-blue) / 0.24) 0%,
    rgb(var(--rgb-blue) / 0.34) 50%,
    rgb(var(--rgb-blue) / 0.22) 100%
  );
  box-shadow: 0 2px 6px rgb(var(--rgb-blue) / 0.14);

  @include tablet {
    top: -11px;
    left: 34px;
    transform: rotate(-11deg);
  }
}

.how-to-start__tape--right {
  right: 22px;
  transform: rotate(9deg);
  background: linear-gradient(
    90deg,
    rgb(var(--rgb-orange) / 0.28) 0%,
    rgb(var(--rgb-orange) / 0.38) 50%,
    rgb(var(--rgb-orange) / 0.26) 100%
  );
  box-shadow: 0 2px 6px rgb(var(--rgb-orange) / 0.14);

  @include tablet {
    right: 48px;
  }
}

.how-to-start__steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 36px;
    row-gap: 32px;
  }

  @include desktop {
    grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(256px, 1.48fr);
    grid-template-rows: 1fr auto auto 144px auto 1fr;
    column-gap: 18px;
    row-gap: 0;
  }
}

.how-to-start__step {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  text-align: center;

  @include desktop {
    &:not(.how-to-start__step--share) {
      grid-row: 2 / 6;
      display: grid;
      grid-template-rows: subgrid;
      justify-items: center;
    }
  }
}

.how-to-start__step--blue {
  --step-color: var(--color-blue);
}

.how-to-start__step--green {
  --step-color: var(--color-green);
}

.how-to-start__step--orange {
  --step-color: var(--color-orange);
}

.how-to-start__num {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin-bottom: 8px;
  border-radius: 50%;
  border: 1.5px solid var(--step-color);
  background: rgb(252 253 255 / 0.94);
  box-shadow: 0 2px 6px rgb(var(--rgb-blue) / 0.1);
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-xs);
  font-weight: 700;
  line-height: 1;

  @include desktop {
    grid-row: 1;
    margin-bottom: 10px;
  }
}

.how-to-start__step-title {
  margin: 0 0 10px;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;

  @include desktop {
    grid-row: 2;
    align-self: start;
    margin-bottom: 12px;
  }
}

.how-to-start__art-box {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;

  @include tablet {
    align-items: flex-end;
    height: 140px;
    margin-bottom: 10px;
  }

  @include desktop {
    grid-row: 3;
    height: 144px;
    margin-bottom: 0;
  }
}

.how-to-start__drawing {
  display: block;
  width: 92px;
  height: 84px;
  margin-bottom: 10px;
  object-fit: contain;
  mix-blend-mode: multiply;

  @include tablet {
    width: 136px;
    height: 136px;
    margin-bottom: 0;
    object-position: center bottom;
  }
}

.how-to-start__step-desc {
  margin: 0;
  max-width: 28ch;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;

  @include desktop {
    grid-row: 4;
    align-self: start;
    max-width: none;
    margin-top: 12px;
    line-height: 1.4;
  }
}

.how-to-start__arrow {
  color: var(--step-color);
  pointer-events: none;
}

.how-to-start__arrow--down {
  display: block;
  width: 20px;
  height: 26px;
  margin-top: 12px;

  @include tablet {
    display: none;
  }
}

.how-to-start__arrow--right {
  display: none;

  @include tablet {
    position: absolute;
    bottom: 54px;
    right: -31px;
    width: 26px;
    height: 20px;
  }

  @include desktop {
    display: block;
    right: -22px;
  }
}

.how-to-start__step:nth-child(odd) .how-to-start__arrow--right {
  @include tablet {
    display: block;
  }
}

.how-to-start__step--share {
  @include tablet {
    grid-column: 1 / -1;
    padding-top: 24px;
    border-top: 1px dashed rgb(var(--rgb-blue) / 0.22);
  }

  @include desktop {
    grid-column: 5;
    grid-row: 1 / -1;
    align-self: center;
    align-items: stretch;
    padding-top: 0;
    border-top: 0;
  }
}

.how-to-start__share-head {
  display: flex;
  flex-direction: column;
  align-items: center;

  @include desktop {
    padding-left: 52px;
  }
}

.how-to-start__step--share .how-to-start__step-title {
  margin-bottom: 12px;

  @include tablet {
    margin-bottom: 16px;
  }

  @include desktop {
    align-self: center;
    margin-bottom: 4px;
  }
}

.how-to-start__share-body {
  width: 100%;

  @include desktop {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr);
    align-items: center;
  }
}

.how-to-start__fork {
  display: none;

  @include desktop {
    display: block;
    width: 54px;
    height: 240px;
    margin-left: -14px;
    pointer-events: none;
  }
}

.how-to-start__fork-students {
  color: var(--color-blue);
}

.how-to-start__fork-library {
  color: var(--color-green);
}

.how-to-start__branches {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: auto auto 1fr;
  column-gap: 16px;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    column-gap: 36px;
  }

  @include desktop {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
}

.how-to-start__branch {
  grid-row: span 3;
  display: grid;
  grid-template-rows: subgrid;
  justify-items: center;
  row-gap: 8px;

  @include desktop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
}

.how-to-start__branch .how-to-start__step-desc {
  align-self: start;
  font-size: var(--text-s);
  line-height: 1.38;

  @include tablet {
    line-height: 1.45;
  }

  @include desktop {
    align-self: center;
    margin-top: 0;
    line-height: 1.35;
  }
}

.how-to-start__branch--library {
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: -8px;
    border-left: 1px dashed rgb(var(--rgb-blue) / 0.22);
  }

  @include tablet {
    &::before {
      top: 6px;
      bottom: 6px;
      left: -18px;
    }
  }

  @include desktop {
    &::before {
      display: none;
    }
  }
}

.how-to-start__branch-title {
  align-self: end;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.25;

  @include tablet {
    font-size: var(--text-m);
  }

  @include desktop {
    align-self: center;
  }
}

.how-to-start__branch-img {
  align-self: center;
  display: block;
  width: 100px;
  height: 74px;
  object-fit: contain;
  mix-blend-mode: multiply;

  @include tablet {
    width: 154px;
    height: 112px;
  }

  @include desktop {
    width: 138px;
    height: 112px;
  }
}

.how-to-start__branch-img--globe {
  width: 74px;
  height: 74px;

  @include tablet {
    width: 112px;
    height: 112px;
  }
}
</style>
