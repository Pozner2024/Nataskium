<template>
  <section class="play-panel" :aria-label="t('playPanel.label')">
    <h2 class="play-panel__title">{{ title }}</h2>

    <div class="play-panel__actions">
      <button
        v-if="isSwitched"
        class="play-panel__button play-panel__button--create"
        type="button"
        :disabled="isSavingCopy"
        @click="saveSwitchedCopy"
      >
        {{ isSavingCopy ? t('playPanel.savingCopy') : t('playPanel.saveAsCopy') }}
      </button>
      <NuxtLink
        v-if="editHref"
        class="play-panel__button"
        :to="editHref"
      >
        {{ t('playPanel.edit') }}
      </NuxtLink>
      <button
        v-else-if="canCopyFromLibrary && !isSwitched"
        class="play-panel__button"
        type="button"
        :disabled="isCopying"
        @click="copyAndEdit"
      >
        {{ isCopying ? t('playPanel.copying') : t('playPanel.copyAndEdit') }}
      </button>
      <button
        v-if="!isSwitched"
        class="play-panel__button play-panel__button--create"
        type="button"
        @click="createActivity"
      >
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

    <div v-if="switchError || templateOptions.length > 0" ref="switcher" class="play-panel__switch">
      <p v-if="switchError" class="play-panel__switch-error" role="alert">{{ switchError }}</p>
      <fieldset v-if="templateOptions.length > 0" class="play-panel__templates" :disabled="isSwitchingTemplate">
        <legend class="play-panel__legend">{{ t('playPanel.switchTemplate') }}</legend>
        <div v-if="isSwitched && activeTemplate && originalType" class="play-panel__switched-bar" role="status">
          <span class="play-panel__switched-text">
            {{ t('playPanel.switchedNotice', { template: t(`gameTypes.${activeTemplate}.name`) }) }}
          </span>
          <button
            class="play-panel__back-original"
            type="button"
            :disabled="isSwitchingTemplate"
            @click="emit('switchTemplate', originalType)"
          >
            {{ t('playPanel.backToOriginal') }}
          </button>
        </div>
        <div class="play-panel__template-list">
          <label v-for="kind in templateOptions" :key="kind" class="play-panel__template">
            <input
              class="play-panel__template-input"
              type="radio"
              name="play-template"
              :value="kind"
              :checked="activeTemplate === kind"
              :disabled="isSwitchingTemplate"
              @change="onTemplateChange(kind, $event)"
            >
            <span class="play-panel__template-chip">
              <span class="play-panel__template-icon">
                <ActivityTypeIcon :type="kind" />
              </span>
              <span class="play-panel__template-name">{{ t(`gameTypes.${kind}.name`) }}</span>
              <span v-if="kind === originalType" class="play-panel__original-badge">
                {{ t('playPanel.originalBadge') }}
              </span>
            </span>
          </label>
        </div>
      </fieldset>
    </div>

    <fieldset ref="styleList" class="play-panel__styles">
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
          <IntroThemePreview :tone="style.tone" :theme-key="style.key" :selected="introTheme === style.key" :pictured="wasNear" />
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useI18n, useLocalePath, useRoute, useRouter } from '#imports'
import { authorizedRequest, restoreSession, useAuthStore } from '@/features/auth'
import { ShareActivityDialog, downloadActivityQrPng } from '@/features/share-activity'
import { ActivityTypeIcon } from '@/entities/activity'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { libraryApi } from '@/entities/library'
import { playUrl, quizApi } from '@/entities/quiz'
import { ApiError, AppButton, AppDialog, AUTH_PATHS, focusInPlace, type PlaySource, TEACHER_PATHS, useOffscreenPause } from '@/shared'

const UNAUTHORIZED_STATUS = 401
const CONFLICT_STATUS = 409
const INVALID_COPY_STATUS = 422
const TOO_MANY_REQUESTS_STATUS = 429
const SERVICE_UNAVAILABLE_STATUS = 503
// Та же шестерёнка, что у вкладки «Настройки» в кабинете учителя
const GEAR_ICON =
  'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'

const props = withDefaults(
  defineProps<{
    title: string
    source: PlaySource
    originalType?: ActivityKind | null
    activeTemplate?: ActivityKind | null
    compatibleTemplates?: readonly ActivityKind[]
    isSwitchingTemplate?: boolean
    switchError?: string
  }>(),
  {
    originalType: null,
    activeTemplate: null,
    compatibleTemplates: () => [],
    isSwitchingTemplate: false,
    switchError: '',
  },
)

const emit = defineEmits<{
  switchTemplate: [template: ActivityKind]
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
const switcher = useTemplateRef<HTMLElement>('switcher')
const isSettingsOpen = ref(false)
// loading="lazy" качает образцы сразу, вместе с обложкой задания, и на медленной сети она приходит позже.
// Запаса нет: на телефоне список начинается сразу под экраном
const { wasNear } = useOffscreenPause(useTemplateRef<HTMLElement>('styleList'), { margin: '0px' })
const isShareOpen = ref(false)
const currentShareUrl = ref('')
const isLoginOpen = ref(false)
const copyMessage = ref('')
const ownedActivity = ref<{ id: string; type: ActivityKind; joinCode: string } | null>(null)
const isResolvingOwner = ref(false)
const isCopying = ref(false)
const isSavingCopy = ref(false)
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
const templateOptions = computed<ActivityKind[]>(() => {
  if (props.originalType === null || props.compatibleTemplates.length === 0) return []
  return [props.originalType, ...props.compatibleTemplates]
})
const isSwitched = computed(
  () => props.originalType !== null && props.activeTemplate !== null && props.activeTemplate !== props.originalType,
)

// Ссылка учителя — без языка (язык ученик получает по браузеру); задание библиотеки — на текущем языке сайта
function shareLink(): string {
  const src = props.source
  if (src.kind === 'share') return playUrl(src.token)
  return window.location.origin + router.resolve(localePath(libraryQuizPath(src.number, props.title))).href
}

async function resolveOwnedActivity(): Promise<void> {
  if (!auth.isAuthenticated) return
  isResolvingOwner.value = true
  try {
    const { quizzes } = await authorizedRequest((accessToken) => quizApi.list(accessToken))
    if (isUnmounted) return
    const src = props.source
    const match =
      src.kind === 'share'
        ? quizzes.find((item) => item.shareToken === src.token)
        : quizzes.find((item) => item.publicNumber === src.number)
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

function formatCopyError(error: unknown): string {
  if (error instanceof ApiError && error.status === INVALID_COPY_STATUS) return t('library.take.errors.invalidCopy')
  if (error instanceof ApiError && error.status === TOO_MANY_REQUESTS_STATUS) return t('library.take.errors.busy')
  if (error instanceof ApiError && error.status === CONFLICT_STATUS) {
    return t('playPanel.copyLimitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
  }
  if (error instanceof ApiError && error.status === SERVICE_UNAVAILABLE_STATUS) {
    return t('playPanel.copyStorageError')
  }
  return t('playPanel.copyError')
}

async function copyAndEdit(): Promise<void> {
  const src = props.source
  if (src.kind !== 'library' || isCopying.value) return
  isCopying.value = true
  copyMessage.value = ''
  try {
    const copied = await authorizedRequest((accessToken) => libraryApi.take(src.number, accessToken))
    if (isUnmounted) return
    await navigateTo(localePath(editActivityPath(copied.type, copied.quizId)))
  } catch (error) {
    if (isUnmounted) return
    if (error instanceof ApiError && error.status === UNAUTHORIZED_STATUS) {
      isLoginOpen.value = true
      return
    }
    copyMessage.value = formatCopyError(error)
  } finally {
    isCopying.value = false
  }
}

async function saveSwitchedCopy(): Promise<void> {
  const targetType = props.activeTemplate
  if (!isSwitched.value || targetType === null || isSavingCopy.value) return
  await sessionCheck
  if (isUnmounted) return
  if (!auth.isAuthenticated) {
    isLoginOpen.value = true
    return
  }

  const src = props.source
  const owned = ownedActivity.value
  isSavingCopy.value = true
  copyMessage.value = ''
  try {
    const created =
      owned !== null
        ? await authorizedRequest((accessToken) => quizApi.convert(owned.id, targetType, accessToken))
        : src.kind === 'library'
          ? await authorizedRequest((accessToken) => libraryApi.take(src.number, accessToken, targetType))
          : null
    if (isUnmounted) return
    if (created === null) {
      copyMessage.value = t('playPanel.copyError')
      return
    }
    await navigateTo(localePath(editActivityPath(created.type, created.quizId)))
  } catch (error) {
    if (isUnmounted) return
    if (error instanceof ApiError && error.status === UNAUTHORIZED_STATUS) {
      isLoginOpen.value = true
      return
    }
    copyMessage.value = formatCopyError(error)
  } finally {
    isSavingCopy.value = false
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

function onTemplateChange(kind: ActivityKind, event: Event): void {
  const input = event.target as HTMLInputElement | null
  const group = input?.closest('fieldset')?.querySelectorAll<HTMLInputElement>('input[name="play-template"]')
  if (group) {
    for (const radio of group) radio.checked = radio.value === props.activeTemplate
  } else if (input) {
    input.checked = props.activeTemplate === kind
  }
  emit('switchTemplate', kind)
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

// На время смены формата список отключён, и браузер снимает с него фокус: потом он возвращается на выбранный формат
let hadSwitcherFocus = false
watch(() => props.isSwitchingTemplate, async (isSwitching) => {
  if (isSwitching) {
    hadSwitcherFocus = switcher.value?.contains(document.activeElement) ?? false
    return
  }
  await nextTick()
  if (!hadSwitcherFocus || document.activeElement !== document.body) return
  focusInPlace(switcher.value?.querySelector<HTMLInputElement>('.play-panel__template-input:checked'))
})

onBeforeUnmount(() => {
  isUnmounted = true
  detachMenuListeners()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

// Телефон: название и шестерёнка в одной строке, кнопки под ними.
// Планшет и шире: название слева, кнопки и шестерёнка справа в одной строке
.play-panel {
  display: grid;
  grid-template-areas:
    'title settings'
    'actions actions'
    'status status'
    'templates templates'
    'styles styles';
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px 10px;
  padding: 20px var(--gutter) 32px;

  @include tablet {
    grid-template-areas:
      'title actions settings'
      'status status status'
      'templates templates templates'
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
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: break-word;
  @include hyphenate-long-words;

  @include tablet {
    padding-inline-end: 14px;
    font-size: var(--text-3xl);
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
  border-radius: var(--radius-pill);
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
  border-radius: var(--radius-m);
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
  border-radius: var(--radius-s);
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
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font-size: var(--text-xs);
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
  font-size: var(--text-s);
}

.play-panel__switch {
  grid-area: templates;
  display: grid;
  gap: 10px;
  min-width: 0;
}

.play-panel__templates {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.play-panel__switched-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.28);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.07);
}

.play-panel__switched-text {
  color: var(--color-text);
  font-size: var(--text-s);
  line-height: 1.35;
}

.play-panel__back-original {
  min-height: 44px;
  padding: 6px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-pill);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.08);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}

.play-panel__switch-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-s);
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

.play-panel__template-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.play-panel__template {
  position: relative;
  display: flex;
}

.play-panel__template-input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;

  &:disabled {
    cursor: default;
  }
}

.play-panel__template-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 6px 14px 6px 8px;
  border: 2px solid rgb(var(--rgb-blue) / 0.28);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;

  .play-panel__template-input:hover:not(:disabled) + & {
    border-color: var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.06);
  }

  .play-panel__template-input:checked + & {
    border-color: var(--color-blue);
    box-shadow: inset 0 0 0 1px var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.08);
    color: var(--color-blue-dark);
  }

  .play-panel__template-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  .play-panel__template-input:disabled + & {
    opacity: 0.6;
  }
}

.play-panel__template-icon {
  display: inline-flex;
  flex: none;
  transform: scale(0.72);
  transform-origin: center;
  margin: -6px;
}

.play-panel__template-name {
  line-height: 1.2;
}

.play-panel__original-badge {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font-size: var(--text-xs);
  font-weight: 700;
}

.play-panel__styles {
  grid-area: styles;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 14px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;

  @include tablet {
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  }
}

.play-panel__legend {
  margin-bottom: 8px;
  padding: 0;
  font-size: var(--text-l);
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
  flex: 1;
  flex-direction: column;
  align-self: flex-start;
  gap: 8px;
  min-width: 0;
  border-radius: var(--radius-s);

  @media (hover: hover) {
    .play-panel__style-input:hover:not(:checked) + & {
      --preview-ring: 0 0 0 2px var(--color-blue);
    }
  }

  // Снаружи кольца выбранного стиля: оно выступает на 6px
  .play-panel__style-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 8px;
  }
}

.play-panel__style-name {
  overflow-wrap: anywhere;
  hyphens: auto;
  hyphenate-limit-chars: 14;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 700;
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
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

@media (prefers-reduced-motion: reduce) {
  .play-panel__button,
  .play-panel__template-chip {
    transition: none;
  }
}
</style>
