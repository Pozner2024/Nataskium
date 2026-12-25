<template>
  <slot name="header" :trash-events="trashEvents" :is-trash-active="dragOverTarget === TRASH_DROP_TARGET" />
  <div class="my-activities">
    <div v-if="status === 'foldersError' || status === 'retryingFolders'" class="my-activities__error">
      <p role="alert">{{ t('teacher.folders.loadError') }}</p>
      <button
        class="my-activities__retry"
        type="button"
        :disabled="status === 'retryingFolders'"
        @click="emit('retry')"
      >
        {{ status === 'retryingFolders' ? t('teacher.activities.loading') : t('teacher.activities.retry') }}
      </button>
    </div>

    <div v-if="status === 'loading'" class="my-activities__loading">
      <p class="my-activities__status" role="status">{{ t('teacher.activities.loading') }}</p>
      <div class="my-activities__toolbar" aria-hidden="true">
        <AppSkeleton class="my-activities__skeleton-create" height="76px" radius="var(--radius-l)" />
        <AppSkeleton width="104px" height="44px" radius="var(--radius-m)" />
      </div>
      <ul class="my-activities__list" :class="`my-activities__list--${view}`" aria-hidden="true">
        <li
          v-for="n in SKELETON_COUNT"
          :key="n"
          class="my-activities__skeleton-card"
          :class="`my-activities__skeleton-card--${view}`"
        >
          <AppSkeleton class="my-activities__skeleton-preview" aspect-ratio="16 / 10" radius="var(--radius-m)" />
          <div class="my-activities__skeleton-info">
            <AppSkeleton width="76%" height="20px" radius="var(--radius-xs)" />
            <AppSkeleton width="54%" height="15px" radius="var(--radius-xs)" />
            <AppSkeleton width="42%" height="22px" radius="var(--radius-pill)" />
          </div>
        </li>
      </ul>
    </div>

    <div v-else-if="status === 'error'" class="my-activities__error">
      <p role="alert">{{ t('teacher.activities.loadError') }}</p>
      <button class="my-activities__retry" type="button" @click="emit('retry')">{{ t('teacher.activities.retry') }}</button>
    </div>

    <template v-else-if="activities.length > 0 || foldersStore.folders.length > 0">
      <div class="my-activities__toolbar">
        <div class="my-activities__create-row">
          <NuxtLink class="my-activities__create" :to="localePath(TEACHER_PATHS.create)">
            <span class="my-activities__create-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
            </span>
            <span class="my-activities__create-text">
              <span class="my-activities__create-title">{{ t('teacher.activities.create') }}</span>
              <span class="my-activities__create-hint">{{ t('teacher.activities.createHint') }}</span>
            </span>
          </NuxtLink>

          <button class="my-activities__create my-activities__create--folder" type="button" @click="emit('createFolder')">
            <span class="my-activities__create-icon my-activities__create-icon--folder" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
                <path d="M12 10v6M9 13h6" />
              </svg>
            </span>
            <span class="my-activities__create-text">
              <span class="my-activities__create-title">{{ t('teacher.sidebar.createFolder') }}</span>
              <span class="my-activities__create-hint">{{ t('teacher.folders.createHint') }}</span>
            </span>
          </button>
        </div>

        <div class="my-activities__controls">
          <div class="my-activities__search" role="search">
            <label class="my-activities__sr-only" :for="searchId">{{ t('teacher.activities.searchLabel') }}</label>
            <svg class="my-activities__search-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              :id="searchId"
              v-model="searchQuery"
              class="my-activities__search-input"
              type="search"
              :placeholder="t('teacher.activities.searchPlaceholder')"
            >
            <button
              v-if="searchQuery !== ''"
              class="my-activities__search-clear"
              type="button"
              :aria-label="t('teacher.activities.clearSearch')"
              @click="searchQuery = ''"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>

          <ViewToggle class="my-activities__view" :view="view" @update:view="setView" />
        </div>
      </div>

      <div v-if="activeFolder !== null" class="my-activities__active-folder">
        <button
          class="my-activities__back-btn"
          :class="{ 'my-activities__back-btn--drop-target': dragOverTarget === ROOT_DROP_TARGET }"
          type="button"
          @click="foldersStore.selectFolder(null)"
          @dragover="onTargetDragOver($event, ROOT_DROP_TARGET)"
          @dragleave="onTargetDragLeave(ROOT_DROP_TARGET)"
          @drop.prevent="onTargetDrop(ROOT_DROP_TARGET)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          <span>{{ t('teacher.sidebar.activities') }}</span>
        </button>
        <span class="my-activities__active-folder-sep" aria-hidden="true">/</span>
        <span class="my-activities__active-folder-name">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
          </svg>
          <span>{{ activeFolder.name }}</span>
        </span>
      </div>

      <ul
        v-if="visibleFolders.length > 0 || filteredActivities.length > 0"
        class="my-activities__list"
        :class="`my-activities__list--${view}`"
      >
        <li
          v-for="folder in visibleFolders"
          :key="`folder-${folder.id}`"
          class="my-activities__item"
          :class="{ 'my-activities__item--dragging': draggingFolderId === folder.id }"
          draggable="true"
          @dragstart="onDragStart($event, folder)"
          @dragend="onDragEnd"
          @dragover="onTargetDragOver($event, folder.id)"
          @dragleave="onTargetDragLeave(folder.id)"
          @drop.prevent="onTargetDrop(folder.id)"
        >
          <FolderCard
            :folder="folder"
            :layout="view === 'tiles' ? 'tile' : 'row'"
            :drop-target="dragOverTarget === folder.id"
            @open="foldersStore.selectFolder(folder.id)"
            @rename="emit('renameFolder', folder)"
            @delete="emit('deleteFolder', folder)"
          />
        </li>

        <li
          v-for="activity in filteredActivities"
          :key="activity.id"
          class="my-activities__item"
          :class="{ 'my-activities__item--dragging': foldersStore.draggingActivity?.id === activity.id }"
          draggable="true"
          @dragstart="onDragStart($event, activity)"
          @dragend="onDragEnd"
        >
          <ActivityCard :activity="activity" :layout="view === 'tiles' ? 'tile' : 'row'" :to="playPreviewPath(activity)">
            <template #preview>
              <IntroThemePreview
                :tone="findTheme(activity.introTheme).tone"
                :theme-key="activity.introTheme"
                :compact="activity.thumbnail !== null && (activity.thumbnail.type === 'truefalse' || activity.thumbnail.type === 'anagram' || activity.thumbnail.type === 'shortanswer')"
              >
                <ActivityThumbnail v-if="activity.thumbnail" :thumbnail="activity.thumbnail" />
              </IntroThemePreview>
            </template>
            <template #actions>
              <ShareLinkButton
                :title="activity.title"
                :compact="view === 'tiles'"
                :short-label="view === 'list' && isStatsSupportedActivity(activity.type)"
                @share="openShare(activity)"
              />
              <button
                v-if="view === 'list' && isStatsSupportedActivity(activity.type)"
                class="my-activities__stats-btn"
                type="button"
                :aria-label="t('teacher.activities.statsLabel', { title: activity.title })"
                @click="emit('stats', activity)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 19V11M12 19V5M19 19V14" />
                </svg>
                <span>{{ t('teacher.activities.stats') }}</span>
              </button>
              <ActivityMenu
                :title="activity.title"
                :show-stats="isStatsSupportedActivity(activity.type)"
                @stats="emit('stats', activity)"
                @edit="emit('edit', activity)"
                @switch-template="emit('switchTemplate', activity)"
                @move="emit('move', activity)"
                @delete="emit('delete', activity)"
              />
            </template>
          </ActivityCard>
        </li>
      </ul>

      <div v-else-if="searchQuery.trim() !== ''" class="my-activities__no-results" role="status">
        <p class="my-activities__no-results-text">{{ t('teacher.activities.searchEmpty', { query: searchQuery.trim() }) }}</p>
        <button class="my-activities__retry" type="button" @click="searchQuery = ''">{{ t('teacher.activities.clearSearch') }}</button>
      </div>

      <div v-else-if="activeFolder !== null" class="my-activities__no-results" role="status">
        <p class="my-activities__no-results-text">{{ t('teacher.folders.emptyFolder', { name: activeFolder.name }) }}</p>
        <button class="my-activities__retry" type="button" @click="foldersStore.selectFolder(null)">
          {{ t('teacher.folders.showAll') }}
        </button>
      </div>

      <ShareActivityDialog
        v-model:open="isShareOpen"
        :title="sharedActivity?.title ?? ''"
        :share-url="sharedUrl"
        :join-code="sharedActivity?.joinCode ?? null"
      />
    </template>

    <AppEmptyState v-else :title="t('teacher.activities.emptyTitle')" :text="t('teacher.activities.emptyText')">
      <template #actions>
        <AppButton :to="localePath(TEACHER_PATHS.create)">{{ t('teacher.activities.create') }}</AppButton>
      </template>
    </AppEmptyState>
  </div>
</template>

<script setup lang="ts">
import { isStatsSupportedActivity } from '@nataskium/shared/schemas'
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { ShareActivityDialog } from '@/features/share-activity'
import { ActivityCard, ActivityThumbnail, type Activity } from '@/entities/activity'
import { useFoldersStore, type FolderSummary } from '@/entities/folder'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { playUrl } from '@/entities/quiz'
import { AppButton, AppEmptyState, AppSkeleton, TEACHER_PATHS, useStoredView, ViewToggle } from '@/shared'
import ActivityMenu from './components/ActivityMenu.vue'
import FolderCard from './components/FolderCard.vue'
import ShareLinkButton from './components/ShareLinkButton.vue'
import type { ActivitiesStatus } from './types'

const props = withDefaults(defineProps<{
  activities: Activity[]
  status?: ActivitiesStatus
}>(), { status: 'ready' })

const emit = defineEmits<{
  stats: [activity: Activity]
  edit: [activity: Activity]
  switchTemplate: [activity: Activity]
  move: [activity: Activity]
  delete: [activity: Activity]
  createFolder: []
  renameFolder: [folder: FolderSummary]
  deleteFolder: [folder: FolderSummary]
  dropToFolder: [payload: { activity: Activity; folderId: string | null }]
  retry: []
}>()

// Свой ключ, не библиотечный: вид в кабинете и в библиотеке выбирается отдельно
const VIEW_STORAGE_KEY = 'nataskium.activities-view'
const ROOT_DROP_TARGET = '__root__'
const TRASH_DROP_TARGET = '__trash__'

const SKELETON_COUNT = 4

const { t } = useI18n()
const localePath = useLocalePath()
const { view, setView } = useStoredView(VIEW_STORAGE_KEY)
const foldersStore = useFoldersStore()

const searchId = useId()
const searchQuery = ref('')
const isShareOpen = ref(false)
const sharedActivity = ref<Activity | null>(null)
const sharedUrl = computed(() => (sharedActivity.value ? playUrl(sharedActivity.value.shareToken) : ''))
const draggingFolderId = ref<string | null>(null)
const dragOverTarget = ref<string | null>(null)

const activeFolder = computed(() => {
  if (foldersStore.activeFolderId === null) return null
  return foldersStore.folders.find((folder) => folder.id === foldersStore.activeFolderId) ?? null
})

// Папки идут первыми в корне «Моих заданий», когда не введён поиск
const visibleFolders = computed(() => {
  if (activeFolder.value !== null || searchQuery.value.trim() !== '') return []
  return foldersStore.folders
})

const filteredActivities = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (query !== '') {
    return props.activities.filter((activity) => {
      const typeName = t(`gameTypes.${activity.type}.name`).toLowerCase()
      return (
        activity.title.toLowerCase().includes(query) ||
        activity.joinCode.includes(query) ||
        typeName.includes(query)
      )
    })
  }

  const folder = activeFolder.value
  if (folder !== null) return props.activities.filter((activity) => activity.folderId === folder.id)

  // При неполном списке папок задания из недоступных папок остаются в корне.
  const folderIds = new Set(foldersStore.folders.map(({ id }) => id))
  return props.activities.filter((activity) => !activity.folderId || !folderIds.has(activity.folderId))
})

function playPreviewPath(activity: Activity): string {
  return localePath(`/play/${encodeURIComponent(activity.shareToken)}`)
}

function openShare(activity: Activity) {
  sharedActivity.value = activity
  isShareOpen.value = true
}

function onDragStart(event: DragEvent, item: Activity | FolderSummary) {
  if ('type' in item) {
    foldersStore.startDragging(item.id, item.folderId ?? null, item.type)
  } else {
    draggingFolderId.value = item.id
  }
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', item.id)
  }
}

function onDragEnd() {
  draggingFolderId.value = null
  dragOverTarget.value = null
  foldersStore.stopDragging()
}

onBeforeUnmount(onDragEnd)

function onTargetDragOver(event: DragEvent, targetId: string) {
  const activity = foldersStore.draggingActivity
  if (targetId === TRASH_DROP_TARGET) {
    if (!activity && !draggingFolderId.value) return
  } else {
    const nextFolderId = targetId === ROOT_DROP_TARGET ? null : targetId
    if (!activity || activity.folderId === nextFolderId) return
  }
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dragOverTarget.value = targetId
}

function onTargetDragLeave(targetId: string) {
  if (dragOverTarget.value === targetId) dragOverTarget.value = null
}

function onTargetDrop(targetId: string) {
  const activityId = foldersStore.draggingActivity?.id
  const folderId = draggingFolderId.value
  onDragEnd()

  if (folderId !== null) {
    if (targetId !== TRASH_DROP_TARGET) return
    const folder = visibleFolders.value.find((item) => item.id === folderId)
    if (folder) emit('deleteFolder', folder)
    return
  }

  const activity = filteredActivities.value.find((item) => item.id === activityId)
  if (!activity) return
  if (targetId === TRASH_DROP_TARGET) {
    emit('delete', activity)
    return
  }

  const nextFolderId = targetId === ROOT_DROP_TARGET ? null : targetId
  if ((activity.folderId ?? null) === nextFolderId) return
  emit('dropToFolder', { activity, folderId: nextFolderId })
}

const trashEvents = {
  dragover: (event: DragEvent) => onTargetDragOver(event, TRASH_DROP_TARGET),
  dragleave: () => onTargetDragLeave(TRASH_DROP_TARGET),
  drop(event: DragEvent) {
    event.preventDefault()
    onTargetDrop(TRASH_DROP_TARGET)
  },
}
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
  border-radius: var(--radius-l);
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
  gap: 12px;

  @include tablet {
    gap: 14px;
  }
}

.my-activities__create-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;

  @include tablet {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
}

.my-activities__controls {
  display: flex;
  flex-direction: column;
  gap: 12px;

  @include tablet {
    flex-direction: row;
    align-items: center;
    gap: 16px;
  }
}

.my-activities__search {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  min-width: 0;
}

.my-activities__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.my-activities__search-icon {
  position: absolute;
  left: 14px;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: var(--color-text-muted);
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}

.my-activities__search-input {
  width: 100%;
  min-height: 48px;
  padding: 0 42px 0 40px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    outline: none;
    border-color: var(--color-blue);
    box-shadow: 0 0 0 3px rgb(var(--rgb-blue) / 0.16);
  }
}

.my-activities__search-clear {
  position: absolute;
  right: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;

  svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
  }
}

.my-activities__no-results {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 28px 20px;
  border-radius: var(--radius-l);
  text-align: center;
  @include card-surface;
}

.my-activities__no-results-text {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
}

.my-activities__view {
  flex: none;
  align-self: flex-end;

  @include tablet {
    align-self: center;
  }
}

.my-activities__create {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 76px;
  padding: 14px 16px;
  border: 2px dashed rgb(var(--rgb-orange) / 0.7);
  border-radius: var(--radius-l);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.2s ease;

  &:hover {
    background: rgb(var(--rgb-orange) / 0.06);
  }

  &:active {
    background: rgb(var(--rgb-orange) / 0.12);
  }
}

.my-activities__create--folder {
  border-color: rgb(var(--rgb-blue) / 0.52);

  &:hover {
    background: rgb(var(--rgb-blue) / 0.06);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.12);
  }
}

.my-activities__create-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-m);
  background: var(--color-orange);
  box-shadow: 0 8px 18px rgb(var(--rgb-orange) / 0.35);

  svg {
    width: 26px;
    height: 26px;
    fill: none;
    stroke: var(--color-white);
    stroke-width: 2.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.my-activities__create-icon--folder {
  background: var(--color-blue);
  box-shadow: 0 8px 18px rgb(var(--rgb-blue) / 0.3);

  svg {
    width: 24px;
    height: 24px;
    stroke-width: 2.2;
  }
}

.my-activities__create-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.my-activities__create-title {
  font-size: var(--text-l);
  font-weight: 700;
}

.my-activities__create-hint {
  color: var(--color-text-muted);
  font-size: var(--text-s);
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
    gap: 16px;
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
  border-radius: var(--radius-l);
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
  border-radius: var(--radius-m);
  background: var(--color-blue-action);
  box-shadow: 0 8px 18px rgb(var(--rgb-blue) / 0.3);
  color: var(--color-white);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: var(--color-blue-dark);
      box-shadow: 0 12px 24px rgb(var(--rgb-blue) / 0.4);
    }
  }

  &:active {
    transform: scale(0.97);
  }
}

.my-activities__active-folder {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.08);
}

.my-activities__back-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 6px 12px 6px 8px;
  border: 0;
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;

  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.14);
    }
  }
}

.my-activities__back-btn--drop-target {
  background: rgb(var(--rgb-blue) / 0.2);
  outline: 2px dashed var(--color-blue);
  outline-offset: -2px;
}

.my-activities__active-folder-sep {
  color: var(--color-text-muted);
  font-weight: 600;
}

.my-activities__active-folder-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 700;

  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: var(--color-blue);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.my-activities__item {
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

.my-activities__item--dragging {
  opacity: 0.55;
}

.my-activities__stats-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  svg {
    flex: none;
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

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
  .my-activities__create,
  .my-activities__back-btn,
  .my-activities__retry,
  .my-activities__stats-btn {
    transition: none;
  }

  .my-activities__retry:active {
    transform: none;
  }
}
</style>
