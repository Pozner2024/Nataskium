<template>
  <section class="play-panel" :aria-label="t('playPanel.label')">
    <h2 class="play-panel__title">{{ title }}</h2>

    <div class="play-panel__actions">
      <NuxtLink
        v-if="editHref"
        class="play-panel__button"
        :to="editHref"
      >
        {{ t('playPanel.edit') }}
      </NuxtLink>
      <button
        v-else-if="canCopyFromLibrary"
        class="play-panel__button"
        type="button"
        :disabled="isCopying"
        @click="copyAndEdit"
      >
        {{ isCopying ? t('playPanel.copying') : t('playPanel.copyAndEdit') }}
      </button>
      <button class="play-panel__button play-panel__button--create" type="button" @click="createActivity">
        {{ t('playPanel.create') }}
      </button>
      <button class="play-panel__button" type="button" @click="openShare">{{ t('playPanel.share') }}</button>
    </div>
    <div ref="settings" class="play-panel__settings">
      <button
        ref="settingsButton"
        class="play-panel__button play-panel__button--icon"
        type="button"
        :aria-label="t('playPanel.settings')"
        :title="t('playPanel.settings')"
        aria-controls="play-panel-settings"
        :aria-expanded="isSettingsOpen"
        @click="isSettingsOpen = !isSettingsOpen"
      >
        <svg class="play-panel__icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="GEAR_ICON" /></svg>
      </button>
      <ul v-if="isSettingsOpen" id="play-panel-settings" class="play-panel__menu">
        <li v-if="ownedActivity?.joinCode">
          <button class="play-panel__menu-item play-panel__menu-item--active" type="button" @click="copyCodeFromMenu">
            <span>{{ t('shareDialog.copyCode') }}</span>
            <span class="play-panel__code-badge">{{ ownedActivity.joinCode }}</span>
          </button>
        </li>
        <li>
          <button class="play-panel__menu-item play-panel__menu-item--active" type="button" @click="copyLinkFromMenu">
            {{ t('shareDialog.copyLink') }}
          </button>
        </li>
        <li>
          <button class="play-panel__menu-item play-panel__menu-item--active" type="button" @click="downloadQrFromMenu">
            {{ t('shareDialog.downloadQr') }}
          </button>
        </li>
        <li>
          <button class="play-panel__menu-item" type="button" disabled>
            {{ t('playPanel.embed') }}
            <span class="play-panel__soon">{{ t('playPanel.soon') }}</span>
          </button>
        </li>
      </ul>
    </div>
    <p class="play-panel__status" role="status">{{ copyMessage }}</p>

    <fieldset class="play-panel__styles">
      <legend class="play-panel__legend">{{ t('playPanel.style') }}</legend>
      <label v-for="style in styles" :key="style.key" class="play-panel__style">
        <input
          class="play-panel__style-input"
          type="radio"
          name="play-style"
          :value="style.key"
          :checked="introTheme === style.key"
          @change="introTheme = style.key"
        >
        <span class="play-panel__style-card">
          <IntroThemePreview :tone="style.tone" />
          <span class="play-panel__style-name">{{ t(style.nameKey) }}</span>
        </span>
      </label>
    </fieldset>

    <ShareActivityDialog
      v-model:open="isShareOpen"
      :title="title"
      :share-url="currentShareUrl"
      :join-code="ownedActivity?.joinCode ?? null"
    />

    <AppDialog v-model:open="isLoginOpen" :title="t('playPanel.login.title')">
      <p class="play-panel__dialog-text">{{ t('playPanel.login.text') }}</p>
      <template #actions>
        <AppButton :to="loginHref">{{ t('playPanel.login.login') }}</AppButton>
        <AppButton color="blue" :to="localePath(AUTH_PATHS.register)">{{ t('playPanel.login.register') }}</AppButton>
        <button class="play-panel__dialog-close" type="button" @click="isLoginOpen = false">{{ t('playPanel.login.close') }}</button>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import { editActivityPath, libraryQuizPath } from '@nataskium/shared/routes'
import {
  INTRO_THEME_KEYS,
  MAX_ACTIVITIES_PER_TEACHER,
  type ActivityKind,
  type IntroThemeKey,
} from '@nataskium/shared/schemas'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useI18n, useLocalePath, useRoute, useRouter } from '#imports'
import { authorizedRequest, restoreSession, useAuthStore } from '@/features/auth'
import { ShareActivityDialog, downloadActivityQrPng } from '@/features/share-activity'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { libraryApi } from '@/entities/library'
import { playUrl, quizApi } from '@/entities/quiz'
import { ApiError, AppButton, AppDialog, AUTH_PATHS, type PlaySource, TEACHER_PATHS } from '@/shared'

const UNAUTHORIZED_STATUS = 401
const CONFLICT_STATUS = 409
// Та же шестерёнка, что у вкладки «Настройки» в кабинете учителя
const GEAR_ICON =
  'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'

const props = defineProps<{
  title: string
  source: PlaySource
}>()

const introTheme = defineModel<IntroThemeKey>('introTheme', { required: true })

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const styles = INTRO_THEME_KEYS.map((key) => findTheme(key))
const settings = useTemplateRef<HTMLElement>('settings')
const settingsButton = useTemplateRef<HTMLButtonElement>('settingsButton')
const isSettingsOpen = ref(false)
const isShareOpen = ref(false)
const currentShareUrl = ref('')
const isLoginOpen = ref(false)
const copyMessage = ref('')
const ownedActivity = ref<{ id: string; type: ActivityKind; joinCode: string } | null>(null)
const isResolvingOwner = ref(false)
const isCopying = ref(false)
let isUnmounted = false
// Гость без признака входа запрос не шлёт: restoreSession сразу считает его гостем
let sessionCheck: Promise<void> = Promise.resolve()

const loginHref = computed(() => router.resolve({ path: localePath(AUTH_PATHS.login), query: { next: route.fullPath } }).href)
const editHref = computed(() =>
  !auth.isAuthenticated || ownedActivity.value === null
    ? null
    : localePath(editActivityPath(ownedActivity.value.type, ownedActivity.value.id)),
)
const canCopyFromLibrary = computed(
  () => props.source.kind === 'library' && auth.isAuthenticated && !isResolvingOwner.value && ownedActivity.value === null,
)

// Ссылка учителя — без языка (язык ученик получает по браузеру); задание библиотеки — на текущем языке сайта
function shareLink(): string {
  if (props.source.kind === 'share') return playUrl(props.source.token)
  return window.location.origin + router.resolve(localePath(libraryQuizPath(props.source.number, props.title))).href
}

async function resolveOwnedActivity(): Promise<void> {
  if (!auth.isAuthenticated) return
  isResolvingOwner.value = true
  try {
    const { quizzes } = await authorizedRequest((accessToken) => quizApi.list(accessToken))
    if (isUnmounted) return
    const match =
      props.source.kind === 'share'
        ? quizzes.find((item) => item.shareToken === props.source.token)
        : quizzes.find((item) => item.publicNumber === props.source.number)
    ownedActivity.value = match ? { id: match.id, type: match.type, joinCode: match.joinCode } : null
  } catch {
    ownedActivity.value = null
  } finally {
    isResolvingOwner.value = false
  }
}

async function initSession(): Promise<void> {
  await restoreSession()
  await resolveOwnedActivity()
}

onMounted(() => {
  sessionCheck = initSession()
})

async function copyAndEdit(): Promise<void> {
  if (props.source.kind !== 'library' || isCopying.value) return
  const { number } = props.source
  isCopying.value = true
  copyMessage.value = ''
  try {
    const copied = await authorizedRequest((accessToken) => libraryApi.take(number, accessToken))
    if (isUnmounted) return
    await navigateTo(localePath(editActivityPath(copied.type, copied.quizId)))
  } catch (error) {
    if (isUnmounted) return
    if (error instanceof ApiError && error.status === UNAUTHORIZED_STATUS) {
      isLoginOpen.value = true
      return
    }
    copyMessage.value =
      error instanceof ApiError && error.status === CONFLICT_STATUS
        ? t('playPanel.copyLimitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
        : t('playPanel.copyError')
  } finally {
    isCopying.value = false
  }
}

async function createActivity(): Promise<void> {
  await sessionCheck
  if (!auth.isAuthenticated) {
    isLoginOpen.value = true
    return
  }
  await navigateTo(localePath(TEACHER_PATHS.create))
}

function openShare(): void {
  currentShareUrl.value = shareLink()
  isShareOpen.value = true
}

async function copyFromMenu(value: string, okKey: string): Promise<void> {
  isSettingsOpen.value = false
  try {
    await navigator.clipboard.writeText(value)
    copyMessage.value = t(okKey)
  } catch {
    copyMessage.value = t('shareDialog.copyFailed')
  }
}

async function copyCodeFromMenu(): Promise<void> {
  const code = ownedActivity.value?.joinCode
  if (!code) return
  await copyFromMenu(code, 'shareDialog.codeCopied')
}

async function copyLinkFromMenu(): Promise<void> {
  await copyFromMenu(shareLink(), 'shareDialog.linkCopied')
}

function downloadQrFromMenu(): void {
  isSettingsOpen.value = false
  downloadActivityQrPng(shareLink(), ownedActivity.value?.joinCode)
}

function onOutsidePointer(event: PointerEvent): void {
  if (settings.value && event.target instanceof Node && !settings.value.contains(event.target)) {
    isSettingsOpen.value = false
  }
}

function onEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  isSettingsOpen.value = false
  settingsButton.value?.focus()
}

function detachMenuListeners(): void {
  document.removeEventListener('pointerdown', onOutsidePointer)
  document.removeEventListener('keydown', onEscape)
}

watch(isSettingsOpen, (open) => {
  if (open) {
    document.addEventListener('pointerdown', onOutsidePointer)
    document.addEventListener('keydown', onEscape)
  } else {
    detachMenuListeners()
  }
})

onBeforeUnmount(() => {
  isUnmounted = true
  detachMenuListeners()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

// Телефон: название и шестерёнка в одной строке, кнопки под ними.
// Планшет и шире: название слева, кнопки и шестерёнка справа в одной строке
.play-panel {
  display: grid;
  grid-template-areas:
    'title settings'
    'actions actions'
    'status status'
    'styles styles';
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px 10px;
  padding: 20px var(--gutter) 32px;

  @include tablet {
    grid-template-areas:
      'title actions settings'
      'status status status'
      'styles styles styles';
    grid-template-columns: minmax(0, 1fr) auto auto;
    width: min(100% - 32px, 960px);
    margin: 0 auto;
    padding: 4px 0 40px;
  }

  @include desktop {
    width: min(100% - 160px, 1200px);
  }
}

.play-panel__title {
  grid-area: title;
  margin: 0;
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: break-word;

  @include tablet {
    padding-inline-end: 14px;
    font-size: 26px;
  }
}

.play-panel__actions {
  grid-area: actions;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px;

  @include tablet {
    justify-content: flex-end;
  }
}

.play-panel__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 8px 18px;
  border: 2px solid var(--color-blue);
  border-radius: 999px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  line-height: 1.2;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.2s ease;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.08);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &[aria-expanded='true'] {
    background: rgb(var(--rgb-blue) / 0.12);
  }

  &--icon {
    display: grid;
    place-items: center;
    width: 48px;
    padding: 0;
  }

  &--create {
    padding-inline: 28px;
    border-color: var(--color-orange);
    background: var(--color-orange);
    color: var(--color-white);

    @media (hover: hover) {
      &:hover {
        background: var(--color-orange-dark);
      }
    }
  }
}

.play-panel__settings {
  grid-area: settings;
  position: relative;
}

.play-panel__icon {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

// Меню поверх страницы, от правого края шестерёнки: в потоке оно раздвигало бы ряд кнопок
.play-panel__menu {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: var(--z-play-panel-menu);
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 220px;
  margin: 8px 0 0;
  padding: 6px;
  border: 2px solid rgb(var(--rgb-blue) / 0.25);
  border-radius: 18px;
  background: var(--color-white);
  box-shadow: 0 10px 24px rgb(var(--rgb-night) / 0.16);
  list-style: none;
}

.play-panel__menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 6px 12px;
  border: 0;
  border-radius: 12px;
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  font-weight: 600;
  text-align: start;
  cursor: not-allowed;

  &--active {
    color: var(--color-text);
    cursor: pointer;

    @media (hover: hover) {
      &:hover {
        background: rgb(var(--rgb-blue) / 0.1);
        color: var(--color-blue-dark);
      }
    }
  }
}

.play-panel__soon,
.play-panel__code-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font-size: 12px;
  font-weight: 700;
}

.play-panel__code-badge {
  font-family: var(--font-display);
  letter-spacing: 0.04em;
}

.play-panel__status {
  grid-area: status;
  min-height: 1.4em;
  margin: -6px 0 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.play-panel__styles {
  grid-area: styles;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.play-panel__legend {
  margin-bottom: 8px;
  padding: 0;
  font-size: 17px;
  font-weight: 700;
}

.play-panel__style {
  position: relative;
  display: flex;
}

// Радиокнопка остаётся ради клавиатуры и скринридера, видна карточка
.play-panel__style-input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

// Плитка: превью стиля и название под ним
.play-panel__style-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 150px;
  padding: 6px 6px 10px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: 16px;
  background: var(--color-white);
  color: var(--color-blue-dark);
  font-weight: 700;

  .play-panel__style-input:checked + & {
    border-color: var(--color-blue);
    box-shadow: inset 0 0 0 2px var(--color-blue);
    color: var(--color-text);
  }

  .play-panel__style-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.play-panel__style-name {
  font-size: 15px;
  line-height: 1.2;
  text-align: center;
}

.play-panel__dialog-text {
  margin: 0;
  line-height: 1.45;
}

.play-panel__dialog-close {
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

@media (prefers-reduced-motion: reduce) {
  .play-panel__button {
    transition: none;
  }
}
</style>
