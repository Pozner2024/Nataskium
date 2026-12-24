<template>
  <div class="trash-activities">
    <div v-if="status === 'loading'" class="trash-activities__loading">
      <p class="trash-activities__status" role="status">{{ t('teacher.trash.loading') }}</p>
      <ul class="trash-activities__list" aria-hidden="true">
        <li v-for="n in SKELETON_COUNT" :key="n" class="trash-activities__skeleton-card">
          <AppSkeleton class="trash-activities__skeleton-preview" aspect-ratio="16 / 10" radius="var(--radius-s)" />
          <div class="trash-activities__skeleton-info">
            <AppSkeleton width="68%" height="20px" radius="var(--radius-xs)" />
            <AppSkeleton width="46%" height="15px" radius="var(--radius-xs)" />
          </div>
        </li>
      </ul>
    </div>

    <div v-else-if="status === 'error'" class="trash-activities__error-state">
      <p role="alert">{{ t('teacher.trash.loadError') }}</p>
      <button class="trash-activities__retry" type="button" @click="load">{{ t('teacher.trash.retry') }}</button>
    </div>

    <template v-else-if="items.length > 0 || nextCursor">
      <p class="trash-activities__notice">{{ t('teacher.trash.retentionNotice') }}</p>

      <p v-if="actionError !== null" class="trash-activities__alert" role="alert">
        {{ t(`teacher.trash.${actionError}`) }}
      </p>

      <ul class="trash-activities__list">
        <li v-for="item in items" :key="item.id" class="trash-activities__card">
          <div class="trash-activities__preview" aria-hidden="true">
            <IntroThemePreview
              :tone="findTheme(item.introTheme).tone"
              :theme-key="item.introTheme"
              :compact="item.thumbnail !== null && (item.thumbnail.type === 'truefalse' || item.thumbnail.type === 'anagram' || item.thumbnail.type === 'shortanswer')"
            >
              <ActivityThumbnail v-if="item.thumbnail" :thumbnail="item.thumbnail" />
            </IntroThemePreview>
          </div>

          <div class="trash-activities__info">
            <h2 class="trash-activities__name">{{ item.title }}</h2>
            <p class="trash-activities__meta">
              <span>{{ t(`gameTypes.${item.type}.name`) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ t('teacher.trash.deletedAt', { date: formatDeletedDate(item.deletedAt) }) }}</span>
            </p>
          </div>

          <div class="trash-activities__actions">
            <button
              class="trash-activities__btn trash-activities__btn--restore"
              type="button"
              :disabled="busyId !== null"
              @click="restore(item)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              <span>{{ t('teacher.trash.restore') }}</span>
            </button>

            <button
              class="trash-activities__btn trash-activities__btn--delete"
              type="button"
              :disabled="busyId !== null"
              @click="askPermanentDelete(item)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
              </svg>
              <span>{{ t('teacher.trash.deleteForever') }}</span>
            </button>
          </div>
        </li>
      </ul>
      <p v-if="pageError" role="alert">{{ t('teacher.trash.loadError') }}</p>
      <AppButton v-if="nextCursor" :disabled="loadingMore || busyId !== null" @click="loadMore">
        {{ loadingMore ? t('teacher.trash.loading') : t('library.more') }}
      </AppButton>
    </template>

    <AppEmptyState v-else :title="t('teacher.trash.emptyTitle')" :text="t('teacher.trash.emptyText')">
      <template #actions>
        <AppButton color="blue" :to="localePath(TEACHER_PATHS.activities)">{{ t('teacher.trash.backToActivities') }}</AppButton>
      </template>
    </AppEmptyState>

    <AppConfirmDialog
      v-model:open="isDeleteOpen"
      danger
      :title="t('teacher.trash.deleteDialog.title')"
      :text="t('teacher.trash.deleteDialog.text', { title: pendingDelete?.title ?? '' })"
      :confirm-label="t('teacher.trash.deleteDialog.confirm')"
      :cancel-label="t('teacher.trash.deleteDialog.cancel')"
      @confirm="confirmPermanentDelete"
    />
  </div>
</template>

<script setup lang="ts">
import type { TrashCursor } from '@nataskium/shared/schemas'
import { onMounted, ref } from 'vue'
import { useI18n, useLocalePath } from '#imports'
import { ActivityThumbnail } from '@/entities/activity'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { quizApi, type TrashedQuizSummary } from '@/entities/quiz'
import { authorizedRequest } from '@/features/auth'
import { ApiError, AppButton, AppConfirmDialog, AppEmptyState, AppSkeleton, TEACHER_PATHS } from '@/shared'

type LoadStatus = 'loading' | 'ready' | 'error'
type ActionErrorKey = 'restoreFailed' | 'limitReached' | 'deleteFailed'

const SKELETON_COUNT = 3
const CONFLICT_STATUS = 409

const { t, locale } = useI18n()
const localePath = useLocalePath()

const items = ref<TrashedQuizSummary[]>([])
const nextCursor = ref<TrashCursor | null>(null)
const loadingMore = ref(false)
const pageError = ref(false)
const status = ref<LoadStatus>('loading')
const busyId = ref<string | null>(null)
const actionError = ref<ActionErrorKey | null>(null)
const isDeleteOpen = ref(false)
const pendingDelete = ref<TrashedQuizSummary | null>(null)

function formatDeletedDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

async function load(): Promise<void> {
  status.value = 'loading'
  actionError.value = null
  try {
    const { quizzes, nextCursor: cursor } = await authorizedRequest((accessToken) => quizApi.listTrash(accessToken))
    items.value = quizzes
    nextCursor.value = cursor
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

async function loadMore(): Promise<void> {
  const cursor = nextCursor.value
  if (!cursor || loadingMore.value) return
  loadingMore.value = true
  pageError.value = false
  try {
    const page = await authorizedRequest((accessToken) => quizApi.listTrash(accessToken, cursor))
    items.value.push(...page.quizzes)
    nextCursor.value = page.nextCursor
  } catch {
    pageError.value = true
  } finally {
    loadingMore.value = false
  }
}

async function restore(item: TrashedQuizSummary): Promise<void> {
  if (busyId.value !== null) return
  busyId.value = item.id
  actionError.value = null
  try {
    await authorizedRequest((accessToken) => quizApi.restore(item.id, accessToken))
    items.value = items.value.filter((entry) => entry.id !== item.id)
    if (items.value.length === 0) await loadMore()
  } catch (error) {
    actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'limitReached' : 'restoreFailed'
  } finally {
    busyId.value = null
  }
}

function askPermanentDelete(item: TrashedQuizSummary) {
  pendingDelete.value = item
  isDeleteOpen.value = true
}

async function confirmPermanentDelete(): Promise<void> {
  const target = pendingDelete.value
  if (!target || busyId.value !== null) return
  busyId.value = target.id
  actionError.value = null
  try {
    await authorizedRequest((accessToken) => quizApi.removePermanent(target.id, accessToken))
    items.value = items.value.filter((entry) => entry.id !== target.id)
    if (items.value.length === 0) await loadMore()
  } catch {
    actionError.value = 'deleteFailed'
  } finally {
    busyId.value = null
    pendingDelete.value = null
  }
}

onMounted(load)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.trash-activities {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.trash-activities__loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.trash-activities__status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.trash-activities__notice {
  margin: 0;
  padding: 12px 16px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.08);
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.trash-activities__alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 1.4;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    margin-top: 1px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-size: var(--text-s);
    font-weight: 700;
    line-height: 1;
  }
}

.trash-activities__error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px 20px;
  border-radius: var(--radius-l);
  text-align: center;
  @include card-surface;

  p {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-m);
  }
}

.trash-activities__retry {
  min-height: 44px;
  padding: 10px 20px;
  border: 0;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  cursor: pointer;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.2);
    }
  }
}

.trash-activities__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.trash-activities__card,
.trash-activities__skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    flex-direction: row;
    align-items: center;
    gap: 16px;
    padding: 14px 18px;
  }
}

.trash-activities__preview,
.trash-activities__skeleton-preview {
  flex: none;
  width: 100%;
  max-width: 120px;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: var(--radius-s);
}

.trash-activities__info,
.trash-activities__skeleton-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.trash-activities__name {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.trash-activities__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
}

.trash-activities__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  @include tablet {
    flex: none;
    justify-content: flex-end;
  }
}

.trash-activities__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 14px;
  border: 0;
  border-radius: var(--radius-s);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;

  svg {
    flex: none;
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.trash-activities__btn--restore {
  background: rgb(var(--rgb-green) / 0.14);
  color: var(--color-green-dark);

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-green) / 0.22);
    }
  }
}

.trash-activities__btn--delete {
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-orange) / 0.24);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .trash-activities__btn {
    transition: none;
  }
}
</style>
