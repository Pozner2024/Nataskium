<template>
  <aside class="teacher-sidebar" :class="{ 'teacher-sidebar--drawer': drawer }">
    <p v-if="dropFailed" class="teacher-sidebar__error" role="alert">{{ t('teacher.folders.moveFailed') }}</p>
    <nav class="teacher-sidebar__nav" :aria-label="t('teacher.sidebar.label')">
      <ul class="teacher-sidebar__list">
        <li>
          <NuxtLink
            class="teacher-sidebar__link"
            :class="{
              'teacher-sidebar__link--active': isActivitiesActive,
              'teacher-sidebar__link--drop-target': isDropOverAll,
            }"
            :to="localePath(TEACHER_PATHS.activities)"
            @click="onAllActivitiesClick"
            @dragover.prevent="onDragOverAll"
            @dragleave="isDropOverAll = false"
            @drop.prevent="onDropToRoot"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
            <span>{{ t('teacher.sidebar.activities') }}</span>
          </NuxtLink>
        </li>
      </ul>

      <hr class="teacher-sidebar__divider">

      <ul class="teacher-sidebar__list">
        <li>
          <NuxtLink
            class="teacher-sidebar__link teacher-sidebar__link--plan"
            :to="localePath(TEACHER_PATHS.plan)"
            exact-active-class="teacher-sidebar__link--active"
            @click="emit('navigate')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.9L12 16.4l-5.2 2.8 1-5.9-4.3-4.1 5.9-.9L12 3Z" />
            </svg>
            <span class="teacher-sidebar__plan-text">
              <span>{{ t('teacher.sidebar.plan') }}</span>
              <span class="teacher-sidebar__plan-sub">{{ t('teacher.sidebar.planFree') }}</span>
            </span>
            <span class="teacher-sidebar__soon">{{ t('teacher.sidebar.soon') }}</span>
          </NuxtLink>
        </li>
        <li>
          <NuxtLink
            class="teacher-sidebar__link"
            :to="localePath(TEACHER_PATHS.settings)"
            exact-active-class="teacher-sidebar__link--active"
            @click="emit('navigate')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            <span>{{ t('teacher.sidebar.settings') }}</span>
          </NuxtLink>
        </li>
      </ul>

      <hr class="teacher-sidebar__divider">

      <div class="teacher-sidebar__support">
        <span class="teacher-sidebar__heading">{{ t('teacher.sidebar.support') }}</span>
        <ul class="teacher-sidebar__support-list">
          <li>
            <component
              :is="faqLink.to ? NuxtLink : 'a'"
              class="teacher-sidebar__support-link"
              :to="faqLink.to"
              :href="faqLink.href"
              @click="emit('navigate')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2 1-1.2 1.8v.5M12 17h.01" />
              </svg>
              <span>{{ faqLink.label }}</span>
            </component>
          </li>
          <li>
            <component
              :is="helpLink.to ? NuxtLink : 'a'"
              class="teacher-sidebar__support-link"
              :to="helpLink.to"
              :href="helpLink.href"
              @click="emit('navigate')"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
                <path d="M8 7h8M8 11h6" />
              </svg>
              <span>{{ helpLink.label }}</span>
            </component>
          </li>
          <li>
            <a class="teacher-sidebar__support-link" :href="SUPPORT_MAILTO" @click="emit('navigate')">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M4 7l8 6 8-6" />
              </svg>
              <span>{{ t('teacher.sidebar.contact') }}</span>
            </a>
          </li>
        </ul>
      </div>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { NuxtLink } from '#components'
import { useI18n, useLocalePath, useRoute } from '#imports'
import { useFoldersStore } from '@/entities/folder'
import { quizApi } from '@/entities/quiz'
import { authorizedRequest } from '@/features/auth'
import { SITE_LINKS, TEACHER_PATHS, useSiteLink } from '@/shared'

withDefaults(defineProps<{ drawer?: boolean }>(), { drawer: false })

const emit = defineEmits<{ navigate: [] }>()

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const resolveLink = useSiteLink()
const foldersStore = useFoldersStore()

const isDropOverAll = ref(false)
const isDropping = ref(false)
const dropFailed = ref(false)

const SUPPORT_MAILTO = 'mailto:hello@nataskium.com'
const faqLink = computed(() => resolveLink(SITE_LINKS.faq))
const helpLink = computed(() => resolveLink(SITE_LINKS.help))
const isActivitiesActive = computed(() =>
  [TEACHER_PATHS.activities, TEACHER_PATHS.trash].some((path) => route.path === localePath(path)),
)

function onAllActivitiesClick() {
  foldersStore.selectFolder(null)
  emit('navigate')
}

function onDragOverAll() {
  if (!foldersStore.draggingActivity || foldersStore.draggingActivity.folderId === null) return
  isDropOverAll.value = true
}

async function onDropToRoot(event: DragEvent) {
  isDropOverAll.value = false
  const dragged = foldersStore.draggingActivity
  const activityId = dragged?.id ?? event.dataTransfer?.getData('text/plain') ?? ''
  if (activityId === '' || isDropping.value) return
  const previousFolderId = dragged?.folderId ?? null
  if (previousFolderId === null) {
    foldersStore.stopDragging()
    return
  }

  isDropping.value = true
  dropFailed.value = false
  try {
    await authorizedRequest((token) => quizApi.moveToFolder(activityId, null, token))
    foldersStore.adjustQuizCount(previousFolderId, -1)
    foldersStore.notifyMoved(activityId, null)
  } catch {
    dropFailed.value = true
  } finally {
    isDropping.value = false
    foldersStore.stopDragging()
  }
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-sidebar__error {
  margin: 0 0 12px;
  padding: 12px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
}

.teacher-sidebar {
  display: flex;
  flex-direction: column;
  width: var(--teacher-sidebar-width);
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.teacher-sidebar--drawer {
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.teacher-sidebar__nav {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}

.teacher-sidebar__list,
.teacher-sidebar__support-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.teacher-sidebar__heading {
  padding: 0 14px;
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.teacher-sidebar__link {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 46px;
  padding: 10px 14px;
  border: 0;
  border-radius: var(--radius-m);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 1.25;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;

  svg {
    flex: none;
    width: 21px;
    height: 21px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.08);
      color: var(--color-blue-dark);
    }
  }
}

.teacher-sidebar__link--active {
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font-weight: 700;
}

.teacher-sidebar__link--drop-target {
  background: rgb(var(--rgb-blue) / 0.18);
  outline: 2px dashed var(--color-blue);
  outline-offset: -2px;
}

.teacher-sidebar__plan-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.teacher-sidebar__plan-sub {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 500;
}

.teacher-sidebar__soon {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-orange) / 0.16);
  color: var(--color-text);
  font-size: var(--text-xs);
  font-weight: 700;
  white-space: nowrap;

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--color-orange-dark);
  }
}

.teacher-sidebar__divider {
  width: 100%;
  height: 1px;
  margin: 4px 0;
  border: 0;
  background: rgb(var(--rgb-blue) / 0.13);
}

.teacher-sidebar__support {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: auto;
  padding-top: 4px;
}

.teacher-sidebar__support-link {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 8px 14px;
  border-radius: var(--radius-s);
  color: var(--color-text-muted);
  font-size: var(--text-m);
  font-weight: 500;
  text-decoration: none;
  transition: background-color 0.2s ease, color 0.2s ease;

  svg {
    flex: none;
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.08);
      color: var(--color-blue-dark);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .teacher-sidebar__link,
  .teacher-sidebar__support-link {
    transition: none;
  }
}
</style>
