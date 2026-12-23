<template>
  <div class="library-filters">
    <div v-if="failed" class="library-filters__subjects">
      <button class="library-filters__subject" type="button" @click="emit('retry')">
        {{ t('library.groupsLabel') }} · {{ t('library.retry') }}
      </button>
    </div>
    <div v-else class="library-filters__subjects" role="group" :aria-label="t('library.groupsLabel')">
      <button class="library-filters__subject" type="button" :aria-pressed="group === null" @click="group = null">
        {{ t('library.allSubjects') }}
      </button>
      <button
        v-for="item in groups"
        :key="item.slug"
        class="library-filters__subject"
        type="button"
        :aria-pressed="group === item.slug"
        @click="group = item.slug"
      >
        {{ item.name }}
      </button>
    </div>

    <div class="library-filters__heading">
      <h2 class="library-filters__title">{{ t('library.readyActivities') }}</h2>
      <button
        class="library-filters__toggle"
        type="button"
        :aria-expanded="open"
        aria-controls="library-filter-panel"
        @click="open = !open"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 7h5m5 0h10M2 17h10m5 0h5" />
          <circle cx="9.5" cy="7" r="2.5" />
          <circle cx="14.5" cy="17" r="2.5" />
        </svg>
        {{ t('library.filters') }}
      </button>
    </div>
    <label v-show="open" id="library-filter-panel" class="library-filters__panel">
      {{ t('library.activityType') }}
      <select v-model="kind" class="library-filters__select">
        <option :value="undefined">{{ t('library.allTypes') }}</option>
        <option v-for="type in ACTIVITY_KINDS" :key="type" :value="type">{{ t(`gameTypes.${type}.name`) }}</option>
      </select>
    </label>
    <button
      v-if="kind && !open"
      type="button"
      class="library-filters__clear"
      :aria-label="t('library.clearType', { type: t(`gameTypes.${kind}.name`) })"
      @click="kind = undefined"
    >
      {{ t(`gameTypes.${kind}.name`) }} <span aria-hidden="true">×</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ACTIVITY_KINDS, type ActivityKind } from '@nataskium/shared/schemas'
import { ref } from 'vue'
import { useI18n } from '#imports'
import type { NamedLibraryGroup } from '@/entities/library'

defineProps<{ groups: NamedLibraryGroup[]; failed: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const group = defineModel<string | null>('group', { required: true })
const kind = defineModel<ActivityKind>('kind')
const { t } = useI18n()
const open = ref(false)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.library-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  container-type: inline-size;

  @include tablet {
    gap: 16px;
  }

  @include desktop {
    gap: 20px;
  }
}

.library-filters__subjects {
  display: flex;
  gap: 8px;
  margin-inline: calc(-1 * var(--library-gutter));
  padding-inline: var(--library-gutter);
  overflow-x: auto;
  scroll-padding-inline: var(--library-gutter);
  scrollbar-width: none;

  @include tablet {
    flex-wrap: wrap;
    gap: 10px;
    margin-inline: 0;
    padding-inline: 0;
    overflow: visible;
  }

  @include desktop {
    gap: 12px;
  }
}

.library-filters__subject,
.library-filters__toggle,
.library-filters__clear,
.library-filters__select {
  min-height: 44px;
  border: 1px solid var(--color-blue-light);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  @media (prefers-reduced-motion: no-preference) {
    transition:
      background-color 0.2s ease,
      border-color 0.2s ease,
      box-shadow 0.2s ease,
      transform 0.2s ease;
  }

  @media (hover: hover) {
    &:hover {
      border-color: var(--color-blue);
      background-color: rgb(var(--rgb-blue) / 0.08);
    }
  }

  &:active {
    border-color: var(--color-blue);
    background-color: rgb(var(--rgb-blue) / 0.18);
  }
}

.library-filters__subject,
.library-filters__toggle,
.library-filters__clear {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 20px;
  border-radius: var(--radius-pill);
  font-size: var(--text-s);
  font-weight: 700;

  @media (prefers-reduced-motion: no-preference) {
    &:active {
      transform: scale(0.98);
    }
  }

  @include tablet {
    font-size: var(--text-m);
  }
}

.library-filters__subject,
.library-filters__toggle {
  position: relative;
  min-height: 32px;
  margin-block: 6px;

  &::before {
    content: '';
    position: absolute;
    inset: -7px 0;
  }

  @include tablet {
    min-height: 44px;
    margin-block: 0;

    &::before {
      content: none;
    }
  }
}

.library-filters__subject {
  max-width: 100%;
  line-height: 1.25;

  @include tablet {
    padding-inline: 13px;
  }

  @include desktop {
    padding-inline: 20px;
  }

  &[aria-pressed='true'] {
    border-color: transparent;
    background:
      linear-gradient(180deg, rgb(var(--rgb-white) / 0.16), transparent 35%) border-box,
      var(--color-blue-action);
    box-shadow: 0 2px 5px rgb(var(--rgb-blue) / 0.28);
    color: var(--color-white);

    @media (hover: hover) {
      &:hover {
        box-shadow: 0 3px 6px rgb(var(--rgb-blue) / 0.4);
      }
    }

    &:active {
      box-shadow: inset 0 2px 5px rgb(var(--rgb-night) / 0.24);
    }
  }
}

.library-filters__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.library-filters__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: min(21px, 5.65cqi);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.035em;
  text-wrap: balance;

  @include tablet {
    font-size: var(--text-3xl);
  }

  @include desktop {
    font-size: var(--text-4xl);
  }
}

.library-filters__toggle {
  padding-inline: 10px;
  border-color: var(--color-blue);
  border-radius: var(--radius-s);
  color: var(--color-blue-dark);

  @include tablet {
    padding-inline: 18px;
    border-radius: var(--radius-m);
  }

  svg {
    width: 21px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
}

.library-filters__panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  font-weight: 500;

  @include tablet {
    justify-self: end;
    width: min(100%, 360px);
    gap: 8px;
  }

  &::after {
    content: '';
    grid-area: 2 / 1;
    place-self: center end;
    width: 9px;
    height: 9px;
    margin: 0 16px 4px 0;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(45deg);
    pointer-events: none;
  }
}

.library-filters__select {
  grid-area: 2 / 1;
  width: 100%;
  padding-inline: 12px 40px;
  border-radius: var(--radius-s);
  appearance: none;

  &:focus {
    border-color: var(--color-blue);
  }
}

.library-filters__toggle[aria-expanded='true'],
.library-filters__clear {
  background-color: rgb(var(--rgb-blue) / 0.1);

  @media (hover: hover) {
    &:hover {
      background-color: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active {
    background-color: rgb(var(--rgb-blue) / 0.24);
  }
}

.library-filters__clear {
  justify-self: start;
  padding-inline: 14px;
  color: var(--color-blue-dark);

  @include tablet {
    justify-self: end;
  }

  span {
    font-size: var(--text-xl);
    line-height: 1;
  }
}
</style>
