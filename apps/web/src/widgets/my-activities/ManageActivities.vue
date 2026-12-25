<template>
  <MyActivities
    :activities="activities"
    :status="status"
    @stats="openStats"
    @edit="edit"
    @switch-template="openSwitchTemplate"
    @move="askMove"
    @delete="askDelete"
    @create-folder="openCreateFolder"
    @rename-folder="openRenameFolder"
    @delete-folder="askDeleteFolder"
    @drop-to-folder="onDropToFolder"
    @retry="load"
  >
    <template #header="header">
      <slot name="header" v-bind="header" />
    </template>
  </MyActivities>
  <p v-if="isRemoveFailed" class="manage-activities__error" role="alert">{{ t('teacher.activities.deleteFailed') }}</p>
  <p v-if="folderActionError" class="manage-activities__error" role="alert">{{ t(`teacher.folders.${folderActionError}`) }}</p>

  <AppConfirmDialog
    v-model:open="isDeleteOpen"
    danger
    :title="t('teacher.activities.deleteDialog.title')"
    :text="t('teacher.activities.deleteDialog.text', { title: pendingDelete?.title ?? '' })"
    :confirm-label="t('teacher.activities.deleteDialog.confirm')"
    :cancel-label="t('teacher.activities.deleteDialog.cancel')"
    @confirm="confirmDelete"
  />

  <AppDialog
    v-model:open="isMoveOpen"
    :title="t('teacher.folders.moveDialogTitle')"
    :close-label="t('teacher.folders.cancel')"
  >
    <p v-if="pendingMove" class="manage-activities__move-subtitle">{{ pendingMove.title }}</p>
    <p v-if="isMoveFailed" class="manage-activities__error" role="alert">
      {{ moveAfterCreate ? t('teacher.folders.moveAfterCreateFailed') : t('teacher.folders.moveFailed') }}
    </p>

    <ul class="manage-activities__folder-list">
      <li>
        <button
          class="manage-activities__folder-option"
          :class="{ 'manage-activities__folder-option--current': (pendingMove?.folderId ?? null) === null }"
          type="button"
          :disabled="isMoving"
          @click="confirmMove(null)"
        >
          <span>{{ t('teacher.folders.noFolder') }}</span>
          <span v-if="(pendingMove?.folderId ?? null) === null" class="manage-activities__folder-check" aria-hidden="true">✓</span>
        </button>
      </li>
      <li v-for="folder in foldersStore.folders" :key="folder.id">
        <button
          class="manage-activities__folder-option"
          :class="{ 'manage-activities__folder-option--current': pendingMove?.folderId === folder.id }"
          type="button"
          :disabled="isMoving"
          @click="confirmMove(folder.id)"
        >
          <span>{{ folder.name }}</span>
          <span v-if="pendingMove?.folderId === folder.id" class="manage-activities__folder-check" aria-hidden="true">✓</span>
        </button>
      </li>
    </ul>

    <p v-if="status === 'foldersError' || status === 'retryingFolders'" class="manage-activities__empty-hint">
      {{ t('teacher.folders.loadError') }}
    </p>
    <p v-else-if="foldersStore.folders.length === 0" class="manage-activities__empty-hint">
      {{ t('teacher.folders.noFoldersYet') }}
    </p>

    <template #actions>
      <button class="manage-activities__new-folder-btn" type="button" @click="openCreateFolderFromMove">
        + {{ t('teacher.sidebar.createFolder') }}
      </button>
    </template>
  </AppDialog>

  <AppDialog
    v-model:open="isFolderFormOpen"
    :title="editingFolder ? t('teacher.folders.renameTitle') : t('teacher.folders.createTitle')"
    :close-label="t('teacher.folders.cancel')"
  >
    <form class="manage-activities__folder-form" @submit.prevent="submitFolderForm">
      <label class="manage-activities__folder-label" :for="folderInputId">{{ t('teacher.folders.nameLabel') }}</label>
      <input
        :id="folderInputId"
        v-model="folderFormName"
        class="manage-activities__folder-input"
        type="text"
        :maxlength="MAX_FOLDER_NAME_LENGTH"
        :placeholder="t('teacher.folders.namePlaceholder')"
        autocomplete="off"
        required
      >
      <p v-if="folderFormError !== null" class="manage-activities__error" role="alert">
        {{ t(`teacher.folders.${folderFormError}`) }}
      </p>
      <div class="manage-activities__folder-actions">
        <AppButton type="submit" :disabled="isSavingFolder || folderFormName.trim() === ''">
          {{ editingFolder ? t('teacher.folders.save') : t('teacher.folders.create') }}
        </AppButton>
        <button class="manage-activities__cancel-btn" type="button" @click="isFolderFormOpen = false">
          {{ t('teacher.folders.cancel') }}
        </button>
      </div>
    </form>
  </AppDialog>

  <AppConfirmDialog
    v-model:open="isDeleteFolderOpen"
    danger
    :title="t('teacher.folders.deleteDialog.title')"
    :text="t('teacher.folders.deleteDialog.text', { name: pendingDeleteFolder?.name ?? '' })"
    :confirm-label="t('teacher.folders.deleteDialog.confirm')"
    :cancel-label="t('teacher.folders.deleteDialog.cancel')"
    @confirm="confirmDeleteFolder"
  />
  <SwitchTemplateDialog
    v-model:open="isSwitchTemplateOpen"
    :activity="pendingSwitchTemplate"
    :authorize="authorizedRequest"
    @converted="onTemplateConverted"
  />
</template>

<script setup lang="ts">
import { activityStatsPath, editActivityPath } from '@nataskium/shared/routes'
import { MAX_FOLDER_NAME_LENGTH, type ConvertActivityResponse } from '@nataskium/shared/schemas'
import { ref, useId } from 'vue'
import { navigateTo, useI18n, useLocalePath } from '#imports'
import type { Activity } from '@/entities/activity'
import { folderApi, useFoldersStore, type FolderSummary } from '@/entities/folder'
import { authorizedRequest } from '@/features/auth'
import { SwitchTemplateDialog } from '@/features/switch-template'
import { ApiError, AppButton, AppConfirmDialog, AppDialog } from '@/shared'
import MyActivities from './MyActivities.vue'
import { useMyActivitiesStore } from './store'
import { useMyActivities } from './useMyActivities'

type FolderFormError = 'saveFailed' | 'limitReached'

const CONFLICT_STATUS = 409

const { t } = useI18n()
const localePath = useLocalePath()
const foldersStore = useFoldersStore()
const activitiesStore = useMyActivitiesStore()
const { activities, status, isRemoveFailed, load, remove, moveToFolder, deleteFolder } = useMyActivities()

const isSwitchTemplateOpen = ref(false)
const pendingSwitchTemplate = ref<Activity | null>(null)

const isDeleteOpen = ref(false)
const pendingDelete = ref<Activity | null>(null)

const isMoveOpen = ref(false)
const pendingMove = ref<Activity | null>(null)
const isMoving = ref(false)
const isMoveFailed = ref(false)

const folderInputId = useId()
const isFolderFormOpen = ref(false)
const editingFolder = ref<FolderSummary | null>(null)
const folderFormName = ref('')
const isSavingFolder = ref(false)
const folderFormError = ref<FolderFormError | null>(null)
const moveAfterCreate = ref(false)
const folderActionError = ref<'moveFailed' | 'deleteFailed' | null>(null)

const isDeleteFolderOpen = ref(false)
const pendingDeleteFolder = ref<FolderSummary | null>(null)

async function openStats(activity: Activity) {
  await navigateTo(localePath(activityStatsPath(activity.id)))
}

async function edit(activity: Activity) {
  await navigateTo(localePath(editActivityPath(activity.type, activity.id)))
}

function openSwitchTemplate(activity: Activity) {
  pendingSwitchTemplate.value = activity
  isSwitchTemplateOpen.value = true
}

async function onTemplateConverted(created: ConvertActivityResponse) {
  activitiesStore.clear()
  await navigateTo(localePath(editActivityPath(created.type, created.quizId)))
}

function askDelete(activity: Activity) {
  pendingDelete.value = activity
  isDeleteOpen.value = true
}

async function confirmDelete() {
  if (!pendingDelete.value) return
  await remove(pendingDelete.value)
}

function askMove(activity: Activity) {
  folderActionError.value = null
  moveAfterCreate.value = false
  pendingMove.value = activity
  isMoveFailed.value = false
  isMoveOpen.value = true
}

async function confirmMove(folderId: string | null) {
  if (!pendingMove.value || isMoving.value) return
  isMoving.value = true
  isMoveFailed.value = false
  const ok = await moveToFolder(pendingMove.value, folderId)
  isMoving.value = false
  if (ok) {
    folderActionError.value = null
    isMoveOpen.value = false
    pendingMove.value = null
  } else {
    isMoveFailed.value = true
    moveAfterCreate.value = false
  }
}

async function onDropToFolder(payload: { activity: Activity; folderId: string | null }) {
  folderActionError.value = await moveToFolder(payload.activity, payload.folderId) ? null : 'moveFailed'
}

function openCreateFolder() {
  editingFolder.value = null
  moveAfterCreate.value = false
  folderFormName.value = ''
  folderFormError.value = null
  isFolderFormOpen.value = true
}

function openCreateFolderFromMove() {
  isMoveOpen.value = false
  editingFolder.value = null
  moveAfterCreate.value = true
  folderFormName.value = ''
  folderFormError.value = null
  isFolderFormOpen.value = true
}

function openRenameFolder(folder: FolderSummary) {
  editingFolder.value = folder
  moveAfterCreate.value = false
  folderFormName.value = folder.name
  folderFormError.value = null
  isFolderFormOpen.value = true
}

async function submitFolderForm() {
  const trimmed = folderFormName.value.trim()
  if (trimmed === '' || isSavingFolder.value) return
  isSavingFolder.value = true
  folderFormError.value = null
  try {
    if (editingFolder.value) {
      const targetId = editingFolder.value.id
      const { folder } = await authorizedRequest((token) => folderApi.rename(targetId, { name: trimmed }, token))
      activitiesStore.invalidateLoad()
      foldersStore.replaceFolder(folder)
      isFolderFormOpen.value = false
    } else {
      const { folder } = await authorizedRequest((token) => folderApi.create({ name: trimmed }, token))
      activitiesStore.invalidateLoad()
      foldersStore.addFolder(folder)
      isFolderFormOpen.value = false
      if (moveAfterCreate.value && pendingMove.value) {
        if (await moveToFolder(pendingMove.value, folder.id)) {
          pendingMove.value = null
          moveAfterCreate.value = false
        } else {
          isMoveFailed.value = true
          isMoveOpen.value = true
        }
      }
    }
  } catch (error) {
    folderFormError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'limitReached' : 'saveFailed'
  } finally {
    isSavingFolder.value = false
  }
}

function askDeleteFolder(folder: FolderSummary) {
  pendingDeleteFolder.value = folder
  isDeleteFolderOpen.value = true
}

async function confirmDeleteFolder() {
  const target = pendingDeleteFolder.value
  if (!target) return
  folderActionError.value = await deleteFolder(target.id) ? null : 'deleteFailed'
  pendingDeleteFolder.value = null
}
</script>

<style scoped lang="scss">
// Текст ошибки тёмный, знак оранжевый: оранжево-тёмный текст на белом дал бы 3.6:1
.manage-activities__error {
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

.manage-activities__move-subtitle {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.manage-activities__folder-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 260px;
  overflow-y: auto;
  margin: 0;
  padding: 0;
  list-style: none;
}

.manage-activities__folder-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-blue) / 0.08);
    }
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.manage-activities__folder-option--current {
  border-color: var(--color-blue);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font-weight: 700;
}

.manage-activities__folder-check {
  flex: none;
  font-weight: 700;
}

.manage-activities__empty-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.manage-activities__new-folder-btn {
  min-height: 44px;
  padding: 10px 16px;
  border: 1.5px dashed rgb(var(--rgb-blue) / 0.36);
  border-radius: var(--radius-m);
  background: transparent;
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.08);
    }
  }
}

.manage-activities__folder-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.manage-activities__folder-label {
  font-size: var(--text-s);
  font-weight: 600;
}

.manage-activities__folder-input {
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.28);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);

  &:focus {
    outline: 2px solid var(--color-blue);
    outline-offset: 1px;
  }
}

.manage-activities__folder-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 6px;
}

.manage-activities__cancel-btn {
  min-height: 44px;
  padding: 10px 16px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  cursor: pointer;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-text) / 0.06);
      color: var(--color-text);
    }
  }
}
</style>
