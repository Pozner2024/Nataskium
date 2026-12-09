<template>
  <div class="my-activities">
    <div v-if="status === 'loading'" class="my-activities__loading">
      <p class="my-activities__status" role="status">{{ t('teacher.activities.loading') }}</p>
      <div class="my-activities__toolbar" aria-hidden="true">
        <AppSkeleton class="my-activities__skeleton-create" height="76px" radius="22px" />
        <AppSkeleton width="104px" height="44px" radius="14px" />
      </div>
      <ul class="my-activities__list" :class="`my-activities__list--${view}`" aria-hidden="true">
        <li
          v-for="n in SKELETON_COUNT"
          :key="n"
          class="my-activities__skeleton-card"
          :class="`my-activities__skeleton-card--${view}`"
        >
          <AppSkeleton class="my-activities__skeleton-preview" aspect-ratio="16 / 10" radius="14px" />
          <div class="my-activities__skeleton-info">
            <AppSkeleton width="76%" height="20px" radius="8px" />
            <AppSkeleton width="54%" height="15px" radius="6px" />
            <AppSkeleton width="42%" height="22px" radius="999px" />
          </div>
        </li>
      </ul>
    </div>

    <div v-else-if="status === 'error'" class="my-activities__error">
      <p role="alert">{{ t('teacher.activities.loadError') }}</p>
      <button class="my-activities__retry" type="button" @click="emit('retry')">{{ t('teacher.activities.retry') }}</button>
    </div>

    <template v-else-if="activities.length > 0">
      <div class="my-activities__toolbar">
        <NuxtLink class="my-activities__create" :to="localePath(TEACHER_PATHS.create)">
          <span class="my-activities__create-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <span class="my-activities__create-text">
            <span class="my-activities__create-title">{{ t('teacher.activities.create') }}</span>
            <span class="my-activities__create-hint">{{ t('teacher.activities.createHint') }}</span>
          </span>
        </NuxtLink>

        <ViewToggle class="my-activities__view" :view="view" @update:view="setView" />
      </div>

      <ul class="my-activities__list" :class="`my-activities__list--${view}`">
        <li v-for="activity in activities" :key="activity.id">
          <ActivityCard :activity="activity" :layout="view === 'tiles' ? 'tile' : 'row'" :to="playPreviewPath(activity)">
            <template #preview>
              <IntroThemePreview :tone="findTheme(activity.introTheme).tone">
                <ActivityThumbnail v-if="activity.thumbnail" :thumbnail="activity.thumbnail" />
              </IntroThemePreview>
            </template>
            <template #actions>
              <ShareLinkButton :title="activity.title" :status="statusOf(activity.id)" :compact="view === 'tiles'" @copy="copyLink(activity)" />
              <ActivityMenu :title="activity.title" @edit="emit('edit', activity)" @delete="emit('delete', activity)" />
            </template>
          </ActivityCard>
        </li>
      </ul>

      <p class="my-activities__status" role="status">{{ announcement }}</p>
    </template>

    <AppEmptyState v-else :title="t('teacher.activities.emptyTitle')" :text="t('teacher.activities.emptyText')">
      <template #actions>
        <AppButton :to="localePath(TEACHER_PATHS.create)">{{ t('teacher.activities.create') }}</AppButton>
      </template>
    </AppEmptyState>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { ActivityCard, ActivityThumbnail, type Activity } from '@/entities/activity'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { playUrl } from '@/entities/quiz'
import { AppButton, AppEmptyState, AppSkeleton, TEACHER_PATHS, useStoredView, ViewToggle } from '@/shared'
import ActivityMenu from './components/ActivityMenu.vue'
import ShareLinkButton from './components/ShareLinkButton.vue'
import type { ActivitiesStatus, ShareLinkStatus } from './types'

withDefaults(defineProps<{
  activities: Activity[]
  status?: ActivitiesStatus
}>(), { status: 'ready' })

const emit = defineEmits<{
  edit: [activity: Activity]
  delete: [activity: Activity]
  retry: []
}>()

// Свой ключ, не библиотечный: вид в кабинете и в библиотеке выбирается отдельно
const VIEW_STORAGE_KEY = 'nataskium.activities-view'

// Сколько кнопка показывает «Ссылка скопирована» перед возвратом к обычной подписи
const COPY_STATUS_MS = 2500

const SKELETON_COUNT = 4

const { t } = useI18n()
const localePath = useLocalePath()
const { view, setView } = useStoredView(VIEW_STORAGE_KEY)

const copied = ref<{ id: string; status: ShareLinkStatus } | null>(null)
const announcement = ref('')
let resetTimer: ReturnType<typeof setTimeout> | undefined

function playPreviewPath(activity: Activity): string {
  return localePath(`/play/${encodeURIComponent(activity.shareToken)}`)
}

function statusOf(id: string): ShareLinkStatus {
  return copied.value?.id === id ? copied.value.status : 'idle'
}

async function copyLink(activity: Activity) {
  let status: ShareLinkStatus = 'copied'
  try {
    await navigator.clipboard.writeText(playUrl(activity.shareToken))
  } catch {
    status = 'failed'
  }
  copied.value = { id: activity.id, status }
  announcement.value = status === 'copied' ? t('teacher.activities.linkCopied') : t('teacher.activities.copyFailed')
  clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    copied.value = null
    announcement.value = ''
  }, COPY_STATUS_MS)
}

onBeforeUnmount(() => clearTimeout(resetTimer))
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.my-activities {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    gap: 20px;
  }
}

.my-activities__loading {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 45vh;

  @include tablet {
    gap: 20px;
  }
}

.my-activities__skeleton-create {
  @include tablet {
    flex: 1;
    max-width: 480px;
  }
}

.my-activities__skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border-radius: 22px;
  @include card-surface;

  @include desktop {
    padding: 14px;
  }
}

.my-activities__skeleton-card--list {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  align-items: center;

  @include tablet {
    grid-template-columns: 160px minmax(0, 1fr);
    gap: 16px;
    padding: 14px;
  }

  @include desktop {
    grid-template-columns: 184px minmax(0, 1fr);
    gap: 20px;
    padding: 16px;
  }
}

.my-activities__skeleton-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 4px;
}

.my-activities__toolbar {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
  }
}

.my-activities__view {
  flex: none;
}

.my-activities__create {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 76px;
  padding: 14px 16px;
  border: 2px dashed rgb(var(--rgb-orange) / 0.7);
  border-radius: 22px;
  background: var(--color-white);
  color: var(--color-text);
  text-decoration: none;
  transition: background-color 0.2s ease;

  @include tablet {
    flex: 1;
    max-width: 480px;
  }

  &:hover {
    background: rgb(var(--rgb-orange) / 0.06);
  }

  &:active {
    background: rgb(var(--rgb-orange) / 0.12);
  }
}

.my-activities__create-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: var(--color-orange);
  box-shadow: 0 8px 18px rgb(var(--rgb-orange) / 0.35);

  svg {
    width: 26px;
    height: 26px;
    fill: none;
    stroke: var(--color-white);
    stroke-width: 2.6;
    stroke-linecap: round;
  }
}

.my-activities__create-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.my-activities__create-title {
  font-size: 17px;
  font-weight: 700;
}

.my-activities__create-hint {
  color: var(--color-text-muted);
  font-size: 14px;
}

.my-activities__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.my-activities__list--tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));

  @include tablet {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  @include desktop {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 20px;
  }
}

.my-activities__status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.my-activities__error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 20px;
  border-radius: 22px;
  @include card-surface;

  p {
    margin: 0;
    font-weight: 500;
  }
}

.my-activities__retry {
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 14px;
  background: var(--color-blue-dark);
  box-shadow: 0 8px 18px rgb(var(--rgb-blue) / 0.3);
  color: var(--color-white);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    box-shadow 0.2s ease,
    transform 0.2s ease;

  @media (hover: hover) {
    &:hover {
      box-shadow: 0 12px 24px rgb(var(--rgb-blue) / 0.4);
    }
  }

  &:active {
    transform: scale(0.97);
  }
}

@media (prefers-reduced-motion: reduce) {
  .my-activities__create,
  .my-activities__retry {
    transition: none;
  }

  .my-activities__retry:active {
    transform: none;
  }
}
</style>
