<template>
  <div class="library-browser" :class="{ 'library-browser--catalog': isCatalog, 'library-browser--examples': type }">
    <div v-if="!type || showList" class="library-browser__toolbar">
      <slot v-if="isCatalog" name="title" />
      <form v-if="!type" class="library-browser__search" role="search" @submit.prevent="submitSearch">
        <label :class="isCatalog ? 'library-browser__sr-only' : 'library-browser__search-label'" for="library-search">{{ t('library.searchLabel') }}</label>
        <div class="library-browser__search-row">
          <svg v-if="isCatalog" class="library-browser__search-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            id="library-search"
            v-model="search"
            class="library-browser__search-input"
            type="search"
            :maxlength="LIBRARY_SEARCH_MAX_LENGTH"
            :placeholder="isCatalog ? t('library.searchLabel') + '…' : t('library.searchPlaceholder')"
            :aria-invalid="isSearchTooShort"
            :aria-describedby="isSearchTooShort ? 'library-search-hint' : undefined"
          >
          <button v-if="!isCatalog" class="library-browser__search-button" type="submit">{{ t('library.search') }}</button>
          <button
            v-else-if="search !== ''"
            class="library-browser__search-clear"
            type="button"
            :aria-label="t('teacher.activities.clearSearch')"
            @click="search = ''"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <p v-if="!isCatalog && isSearchTooShort" id="library-search-hint" class="library-browser__hint" role="alert">
          {{ t('library.searchTooShort', { min: LIBRARY_SEARCH_MIN_LENGTH }) }}
        </p>
      </form>

      <slot v-if="isCatalog" name="nat" />
      <LibraryFilters
        v-if="isCatalog"
        v-model:group="selectedGroup"
        v-model:kind="selectedType"
        class="library-browser__filters"
        :groups="groups"
        :failed="isGroupsFailed"
        @retry="loadGroups"
      />
      <ViewToggle v-else-if="showList" class="library-browser__view" :view="view" @update:view="setView" />
    </div>

    <p v-if="isCatalog && isSearchTooShort" id="library-search-hint" class="library-browser__empty" role="status">
      {{ t('library.searchTooShort', { min: LIBRARY_SEARCH_MIN_LENGTH }) }}
    </p>

    <div v-else-if="status === 'loading'" class="library-browser__loading">
      <p class="library-browser__sr-only" role="status">{{ t('library.loading') }}</p>
      <ul class="library-browser__list" :class="`library-browser__list--${view}`" aria-hidden="true">
        <li v-for="n in SKELETON_COUNT" :key="n" class="library-browser__card">
          <AppSkeleton aspect-ratio="16 / 10" radius="var(--radius-m)" />
          <div class="library-browser__skeleton-info">
            <AppSkeleton width="78%" height="20px" radius="var(--radius-xs)" />
            <AppSkeleton width="52%" height="15px" radius="var(--radius-xs)" />
            <AppSkeleton width="40%" height="22px" radius="var(--radius-pill)" />
          </div>
          <AppSkeleton class="library-browser__skeleton-action" height="44px" radius="var(--radius-m)" />
        </li>
      </ul>
    </div>

    <div v-else-if="status === 'error'" class="library-browser__error">
      <p role="alert">{{ t('library.loadError') }}</p>
      <button class="library-browser__button" type="button" @click="reload">{{ t('library.retry') }}</button>
    </div>

    <div v-else-if="isCatalog && appliedSearch && quizzes.length === 0" class="library-browser__no-results">
      <p class="library-browser__empty" role="status">{{ t('teacher.activities.searchEmpty', { query: appliedSearch }) }}</p>
      <button class="library-browser__button" type="button" @click="search = ''">{{ t('teacher.activities.clearSearch') }}</button>
    </div>

    <p v-else-if="quizzes.length === 0" class="library-browser__empty" role="status">
      {{ emptyText }}
    </p>

    <template v-else>
      <ul class="library-browser__list" :class="`library-browser__list--${view}`">
        <li v-for="quiz in quizzes" :key="quiz.number" class="library-browser__card">
          <IntroThemePreview
            :tone="findTheme(quiz.introTheme).tone"
            :theme-key="quiz.introTheme"
            :compact="quiz.thumbnail !== null && (quiz.thumbnail.type === 'truefalse' || quiz.thumbnail.type === 'anagram' || quiz.thumbnail.type === 'shortanswer')"
          >
            <ActivityThumbnail v-if="quiz.thumbnail" :thumbnail="quiz.thumbnail" />
          </IntroThemePreview>
          <div class="library-browser__info">
            <component :is="type || isCatalog ? 'h3' : 'h2'" class="library-browser__title">
              <NuxtLink class="library-browser__link" :to="localePath(libraryQuizPath(quiz.number, quiz.title))">{{ quiz.title }}</NuxtLink>
            </component>
            <p v-if="!type" class="library-browser__type">{{ t(`gameTypes.${quiz.type}.name`) }}</p>
            <p class="library-browser__meta">
              {{ metaText(quiz) }}
            </p>
            <p class="library-browser__grade" :class="{ 'library-browser__grade--none': !quiz.graded }">
              {{ quiz.graded ? t('library.graded') : t('library.notGraded') }}
            </p>
          </div>
          <div class="library-browser__actions">
            <TakeLibraryQuizButton
              compact
              :is-signed-in="auth.isAuthenticated"
              :is-ready="isSessionChecked"
              :take="() => take(quiz.number)"
              @taken="(quizId) => onTaken(quiz, quizId)"
              @login-required="isLoginOpen = true"
            />
          </div>
        </li>
      </ul>

      <p v-if="isMoreFailed" class="library-browser__hint" role="alert">{{ t('library.loadError') }}</p>
      <button v-if="hasNext" class="library-browser__button" type="button" :disabled="isLoadingMore" @click="loadMore">
        {{ isLoadingMore ? t('library.loading') : t('library.more') }}
      </button>
    </template>

    <LibraryLoginDialog :open="isLoginOpen" :login-to="loginTo" :register-to="localePath(AUTH_PATHS.register)" @close="isLoginOpen = false" />
  </div>
</template>

<script setup lang="ts">
import { libraryQuizPath } from '@nataskium/shared/routes'
import { type ActivityKind, LIBRARY_SEARCH_MAX_LENGTH, LIBRARY_SEARCH_MIN_LENGTH } from '@nataskium/shared/schemas'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useI18n, useLocalePath, useRoute } from '#imports'
import { ACTIVITY_COUNT_KEYS, ActivityThumbnail } from '@/entities/activity'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { type LibraryListItem, libraryApi, useLibraryGroups } from '@/entities/library'
import { authorizedRequest, restoreSession, useAuthStore } from '@/features/auth'
import { TakeLibraryQuizButton, type TakenActivity, takenEditPath } from '@/features/take-library-quiz'
import { AUTH_PATHS, AppSkeleton, ViewToggle } from '@/shared'
import LibraryFilters from './components/LibraryFilters.vue'
import LibraryLoginDialog from './components/LibraryLoginDialog.vue'
import { useLibraryBrowser } from './useLibraryBrowser'
import { useLibraryView } from './useLibraryView'

// Без параметров — вся библиотека с выбором предмета и типа задания.
const props = defineProps<{
  group?: string
  type?: ActivityKind
}>()

const SKELETON_COUNT = 4
const SEARCH_DELAY_MS = 300

const { t } = useI18n()

function countText(type: ActivityKind, count: number): string {
  return t(ACTIVITY_COUNT_KEYS[type].library, { count })
}

const localePath = useLocalePath()
const { groups, isFailed: isGroupsFailed, load: loadGroups } = useLibraryGroups()
const isCatalog = computed(() => !props.group && !props.type)
const selectedGroup = defineModel<string | null>('selectedGroup', { default: null })
const selectedType = ref<ActivityKind>()
const {
  search,
  appliedSearch,
  quizzes,
  hasNext,
  status,
  isLoadingMore,
  isMoreFailed,
  isSearchTooShort,
  reload,
  loadMore,
  applySearch,
} = useLibraryBrowser(() => props.group ?? selectedGroup.value, () => props.type ?? selectedType.value)
watch([selectedGroup, selectedType], reload)

let searchTimer: ReturnType<typeof setTimeout> | undefined

function submitSearch() {
  clearTimeout(searchTimer)
  void applySearch()
}

watch(search, (value) => {
  if (!isCatalog.value) return
  if (value.trim() === '') return submitSearch()
  clearTimeout(searchTimer)
  searchTimer = setTimeout(submitSearch, SEARCH_DELAY_MS)
})

onBeforeUnmount(() => clearTimeout(searchTimer))

const { view: storedView, setView } = useLibraryView()
const view = computed(() => isCatalog.value ? 'tiles' : storedView.value)
const showList = computed(() => status.value !== 'loading' && status.value !== 'error' && quizzes.value.length > 0)

const emptyText = computed(() => {
  if (props.type !== undefined) return t('gameTypes.noExamples')
  if (isCatalog.value) return t('library.nothingFound')
  return appliedSearch.value === null ? t('library.empty') : t('library.nothingFound')
})

function groupName(slug: string): string {
  return groups.value.find((item) => item.slug === slug)?.name ?? ''
}

function metaText(quiz: LibraryListItem): string {
  const group = groupName(quiz.groupSlug)
  const count = countText(quiz.type, quiz.questionCount)
  return group === '' ? count : `${group} · ${count}`
}

const route = useRoute()
const auth = useAuthStore()
// Пока сессия не проверена, кнопки «Взять себе» выключены: гостя не примут за вошедшего
const isSessionChecked = ref(false)
const isLoginOpen = ref(false)

function take(number: number): Promise<TakenActivity> {
  return authorizedRequest((token) => libraryApi.take(number, token))
}

// Копия того же типа, что и задание в списке: по нему выбирается редактор
function onTaken(quiz: LibraryListItem, quizId: string): void {
  void navigateTo(localePath(takenEditPath({ quizId, type: quiz.type })))
}

// После входа учитель возвращается в тот же раздел и поиск; next проверит safeNextPath на странице входа
const loginTo = computed(() => ({ path: localePath(AUTH_PATHS.login), query: { next: route.fullPath } }))

onMounted(async () => {
  void loadGroups()
  void reload()
  // Статус 'unknown' после сетевой ошибки считаем гостем: кнопка включается и ведёт к окну входа
  try {
    await restoreSession()
  } finally {
    isSessionChecked.value = true
  }
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.library-browser {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    gap: 20px;
  }
}

.library-browser__toolbar {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
  }
}

.library-browser__search {
  display: flex;
  flex-direction: column;
  gap: 8px;

  @include tablet {
    flex: 1;
    max-width: 560px;
  }
}

.library-browser__view {
  flex: none;
}

.library-browser__search-label {
  font-size: var(--text-m);
  font-weight: 500;
}

.library-browser__search-row {
  display: flex;
  gap: 8px;
}

.library-browser__search-input {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding: 10px 14px;
  border: 2px solid var(--color-text-muted);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  // 16px — меньше, и iOS Safari при фокусе увеличивает страницу
  font-size: var(--text-m);

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

%soft-button {
  min-height: 48px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active:not(:disabled) {
    background: rgb(var(--rgb-blue) / 0.24);
  }

  &:disabled {
    cursor: progress;
    opacity: 0.6;
  }
}

.library-browser__search-button {
  @extend %soft-button;

  flex: none;
}

.library-browser__button {
  @extend %soft-button;

  align-self: center;
}

.library-browser__hint {
  margin: 0;
  font-size: var(--text-s);
  font-weight: 500;
}

.library-browser__empty {
  margin: 24px 0 0;
  color: var(--color-text-muted);
  font-weight: 500;
  text-align: center;
}

.library-browser__no-results {
  @include card-surface;

  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 28px 20px;
  border-radius: var(--radius-l);
  overflow-wrap: anywhere;

  .library-browser__empty {
    margin: 0;
  }
}

.library-browser__loading {
  min-height: 45vh;
}

// На странице игры под списком сразу подвал. Высота у загрузки, пустого списка и ошибки одна, чтобы он не прыгал
.library-browser--examples {
  .library-browser__loading,
  .library-browser__empty,
  .library-browser__error {
    min-height: 45vh;
    margin-top: 0;
  }

  .library-browser__empty {
    padding-top: 24px;
  }

  .library-browser__loading {
    max-height: 45vh;
    overflow: hidden;
    mask-image: linear-gradient(to bottom, #000 60%, transparent);
  }
}

.library-browser__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.library-browser__skeleton-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 0 4px;
}

.library-browser__skeleton-action {
  margin-top: auto;
}

.library-browser__error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  text-align: center;

  p {
    margin: 0;
    font-weight: 500;
  }
}

.library-browser__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.library-browser__list--tiles {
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

.library-browser__list--list {
  gap: 10px;

  @include tablet {
    gap: 12px;
  }
}

.library-browser__card {
  position: relative;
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

.library-browser__list--list .library-browser__card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  align-items: center;

  @include tablet {
    grid-template-columns: 160px minmax(0, 1fr) auto;
    gap: 16px;
    padding: 14px;
  }

  @include desktop {
    grid-template-columns: 184px minmax(0, 1fr) auto;
    gap: 20px;
    padding: 16px;
  }
}

.library-browser__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 0 4px 4px;
}

.library-browser__list--list .library-browser__info {
  padding: 0;
}

// Над растянутой ссылкой карточки: позиционированный блок позже в дереве рисуется поверх её ::after
.library-browser__actions {
  position: relative;
  margin-top: auto;
}

.library-browser__list--list .library-browser__actions {
  grid-column: 2;
  justify-self: start;
  width: min(100%, 220px);
  margin-top: 0;

  @include tablet {
    grid-column: 3;
    justify-self: end;
    width: auto;
  }
}

.library-browser__title {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.library-browser__link {
  color: inherit;
  text-decoration: none;

  // Вся плитка кликабельна: ссылка растянута на карточку, она же даёт зону касания ≥ 44px
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  &:focus-visible {
    outline: none;

    &::after {
      outline: 3px solid var(--color-blue);
      outline-offset: 2px;
    }
  }

  @media (hover: hover) {
    &:hover {
      text-decoration: underline;
    }
  }
}

.library-browser__type {
  margin: 0;
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.4;
}

.library-browser__meta {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.library-browser__grade {
  align-self: flex-start;
  margin: 4px 0 0;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-green) / 0.16);
  font-size: var(--text-s);
  font-weight: 500;
}

.library-browser__grade--none {
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-text-muted);
}

.library-browser--catalog {
  --card-radius: var(--radius-m);

  gap: 10px;

  @include tablet {
    --card-radius: var(--radius-l);

    gap: 16px;
  }

  @include desktop {
    gap: 20px;
  }

  .library-browser__toolbar {
    display: grid;
    grid-template-columns: 59% minmax(0, 1fr);
    gap: 12px 0;
    padding-top: 12px;
    container-type: inline-size;

    @include tablet {
      grid-template-columns: minmax(0, 1fr) 224px;
      gap: 16px;
      padding-top: 16px;
    }

    @include desktop {
      grid-template-columns: minmax(0, 1fr) 268px;
      gap: 24px 32px;
      padding-top: 24px;
    }
  }

  .library-browser__search {
    grid-area: 2 / 1;
    align-self: start;
    min-width: 0;
    max-width: none;
  }

  .library-browser__filters {
    grid-column: 1 / -1;
  }

  .library-browser__search-row {
    position: relative;
    align-items: center;
  }

  .library-browser__search-icon {
    position: absolute;
    left: 10px;
    width: 18px;
    fill: none;
    stroke: var(--color-text-muted);
    stroke-width: 2;
    stroke-linecap: round;
    pointer-events: none;

    @include tablet {
      left: 14px;
    }
  }

  .library-browser__search-input {
    padding: 0 42px 0 32px;
    border: 1.5px solid rgb(var(--rgb-blue) / 0.22);
    border-radius: var(--radius-m);
    font-size: var(--text-m);

    &:placeholder-shown {
      padding-right: 8px;
      text-overflow: ellipsis;
    }

    &::placeholder {
      font-size: min(15px, 4.2cqi);
    }

    @include tablet {
      min-height: 52px;
      padding-left: 40px;

      &::placeholder {
        font-size: inherit;
      }
    }

    @media (hover: hover) {
      &:hover {
        border-color: var(--color-blue-light);
      }
    }

    &::-webkit-search-cancel-button,
    &::-webkit-search-decoration {
      display: none;
    }

    &:focus {
      outline: none;
      border-color: var(--color-blue);
      box-shadow: 0 0 0 3px rgb(var(--rgb-blue) / 0.16);
    }

    &[aria-invalid='true'] {
      border-color: var(--color-orange-dark);
    }
  }

  .library-browser__search-clear {
    position: absolute;
    right: 2px;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-muted);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    svg {
      width: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
    }
  }

  .library-browser__button {
    padding-inline: 24px;
    border-radius: var(--radius-pill);
  }

  .library-browser__button,
  .library-browser__search-clear {
    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: rgb(var(--rgb-blue) / 0.16);
        color: var(--color-blue-dark);
      }
    }

    &:active:not(:disabled) {
      background: rgb(var(--rgb-blue) / 0.24);
      color: var(--color-blue-dark);
    }
  }

  .library-browser__card {
    min-width: 0;
    gap: 10px;
    padding: 9px;
    border-radius: var(--card-radius);

    @include tablet {
      gap: 12px;
      padding: 12px;
    }

    @include desktop {
      padding: 14px;
    }

    @media (hover: hover) {
      &:has(.library-browser__link:hover) {
        border-color: var(--color-blue-light);
        box-shadow: 0 8px 20px rgb(var(--rgb-blue) / 0.16);
      }
    }

    &:has(.library-browser__link:active) {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.06);
    }
  }

  .library-browser__info {
    flex: 1;
    gap: 4px;
    padding: 0 3px;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .library-browser__title {
    font-size: var(--text-m);

    @include tablet {
      font-size: var(--text-l);
    }
  }

  .library-browser__meta {
    font-size: var(--text-s);
    line-height: 1.4;
  }

  .library-browser__link {
    border-radius: var(--card-radius);

    @media (hover: hover) {
      &:hover {
        color: var(--color-blue-dark);
        text-underline-offset: 3px;
      }
    }
  }

  .library-browser__grade {
    margin-top: auto;
  }

  @media (prefers-reduced-motion: no-preference) {
    .library-browser__card,
    .library-browser__search-input {
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }

    .library-browser__button,
    .library-browser__search-clear {
      transition: background-color 0.2s ease, transform 0.2s ease;

      &:active:not(:disabled) {
        transform: scale(0.98);
      }
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .library-browser__search-button,
  .library-browser__button {
    transition: none;
  }
}
</style>
