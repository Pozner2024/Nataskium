<template>
  <article
    class="folder-card"
    :class="[`folder-card--${layout}`, { 'folder-card--drop': dropTarget }]"
  >
    <button class="folder-card__open-area" type="button" @click="emit('open')">
      <span class="folder-card__cover" aria-hidden="true">
        <span class="folder-card__tab" />
        <span class="folder-card__back" />
        <template v-if="folder.quizCount > 0">
          <span class="folder-card__sheet folder-card__sheet--back" />
          <span class="folder-card__sheet folder-card__sheet--front">
            <span class="folder-card__dot folder-card__dot--green" />
            <span class="folder-card__dot folder-card__dot--orange" />
            <span class="folder-card__dot folder-card__dot--blue" />
          </span>
        </template>
        <span class="folder-card__front" />
        <span v-if="dropTarget" class="folder-card__drop-pill">{{ t('teacher.folders.dropHere') }}</span>
      </span>

      <span class="folder-card__info">
        <span class="folder-card__title">{{ folder.name }}</span>
        <span class="folder-card__meta">{{ t('teacher.folders.count', { count: folder.quizCount }) }}</span>
      </span>
    </button>

    <div class="folder-card__actions">
      <button v-if="layout === 'tile'" class="folder-card__open-btn" type="button" @click="emit('open')">
        {{ t('teacher.folders.open') }}
      </button>
      <FolderMenu :name="folder.name" @rename="emit('rename')" @delete="emit('delete')" />
    </div>
  </article>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import type { FolderSummary } from '@/entities/folder'
import FolderMenu from './FolderMenu.vue'

withDefaults(defineProps<{
  folder: FolderSummary
  layout?: 'tile' | 'row'
  dropTarget?: boolean
}>(), {
  layout: 'tile',
  dropTarget: false,
})

const emit = defineEmits<{
  open: []
  rename: []
  delete: []
}>()

const { t } = useI18n()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.folder-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  padding: 12px;
  border-radius: var(--radius-l);
  @include card-surface;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;

  @include desktop {
    padding: 14px;
  }

  @media (hover: hover) {
    &:hover {
      box-shadow: 0 12px 26px rgb(var(--rgb-blue) / 0.14);

      .folder-card__sheet--front {
        transform: translateY(-6px);
      }

      .folder-card__sheet--back {
        transform: translateY(-3px);
      }

      .folder-card__title {
        text-decoration: underline;
        text-decoration-color: rgb(var(--rgb-blue) / 0.45);
        text-underline-offset: 3px;
      }
    }
  }
}

.folder-card--row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  height: auto;
  gap: 12px;

  @include tablet {
    gap: 16px;
    padding: 14px;
  }

  @include desktop {
    gap: 20px;
    padding: 16px;
  }
}

.folder-card--drop {
  border-color: var(--color-blue);
  background: rgb(var(--rgb-blue) / 0.05);
  box-shadow: 0 0 0 4px rgb(var(--rgb-blue) / 0.22), 0 12px 28px rgb(var(--rgb-blue) / 0.18);
  transform: scale(1.015);

  .folder-card__sheet--front {
    transform: translateY(-9px);
  }
}

.folder-card__open-area {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:focus-visible {
    border-radius: var(--radius-s);
    outline: 3px solid var(--color-blue);
    outline-offset: 2px;
  }
}

.folder-card--row .folder-card__open-area {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  align-items: center;
  gap: 12px;

  @include tablet {
    grid-template-columns: 160px minmax(0, 1fr);
    gap: 16px;
  }

  @include desktop {
    grid-template-columns: 184px minmax(0, 1fr);
    gap: 20px;
  }
}

.folder-card__cover {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
}

.folder-card__tab {
  position: absolute;
  top: 0;
  left: 0;
  width: 42%;
  height: 20%;
  border-radius: var(--radius-s) var(--radius-m) 0 0;
  background: var(--color-blue-dark);
}

.folder-card__back {
  position: absolute;
  inset: 12% 0 0 0;
  border-radius: 0 var(--radius-m) var(--radius-m) var(--radius-m);
  background: var(--color-blue-dark);
}

.folder-card__sheet {
  position: absolute;
  left: 7%;
  right: 7%;
  height: 54%;
  border: 1px solid rgb(var(--rgb-blue) / 0.24);
  border-radius: var(--radius-s);
  background: var(--color-white);
  transition: transform 0.2s ease;
}

.folder-card__sheet--back {
  top: 10%;
  left: 12%;
  right: 12%;
  opacity: 0.78;
}

.folder-card__sheet--front {
  top: 16%;
  display: flex;
  gap: 6px;
  padding: 8px 11px;
  box-shadow: 0 4px 10px rgb(var(--rgb-night) / 0.08);
}

.folder-card__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.folder-card__dot--green {
  background: var(--color-green);
}

.folder-card__dot--orange {
  background: var(--color-orange);
}

.folder-card__dot--blue {
  background: var(--color-blue);
}

.folder-card__front {
  position: absolute;
  inset: 32% 0 0 0;
  border-radius: var(--radius-m);
  background: linear-gradient(160deg, var(--color-blue-light) 0%, var(--color-blue) 100%);
  box-shadow: inset 0 1px 0 rgb(var(--rgb-white) / 0.45), 0 6px 14px rgb(var(--rgb-blue) / 0.24);
}

.folder-card__drop-pill {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 700;
  white-space: nowrap;
  box-shadow: 0 6px 16px rgb(var(--rgb-night) / 0.16);
}

.folder-card__info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 0 4px;
}

.folder-card__title {
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.folder-card__meta {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
}

.folder-card__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
}

.folder-card--row .folder-card__actions {
  margin-top: 0;
}

.folder-card__open-btn {
  flex: 1;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.24);
  }
}

@media (prefers-reduced-motion: reduce) {
  .folder-card,
  .folder-card__sheet,
  .folder-card__open-btn {
    transition: none;
  }

  .folder-card--drop {
    transform: none;
  }
}
</style>
