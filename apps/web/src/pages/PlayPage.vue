<template>
  <div :class="{ 'play-page-root--loading': view.kind === 'loading' }">
    <!-- Нейтральный каркас вне IntroPlayer: пока тема задания неизвестна, не мигаем тёмно-синим фоном -->
    <section v-if="view.kind === 'loading'" class="play-skeleton__player play-skeleton__player--inline">
      <p class="play-page__message" role="status">{{ t('play.loading') }}</p>
      <!-- Тот же каркас сервер отдаёт до загрузки скриптов: server/plugins/playSkeleton.ts -->
      <div class="play-skeleton__stage" aria-hidden="true">
        <div class="play-skeleton__card">
          <span class="play-skeleton__line play-skeleton__line--type" />
          <span class="play-skeleton__line" />
          <span class="play-skeleton__line play-skeleton__line--short" />
          <span class="play-skeleton__line play-skeleton__line--button" />
        </div>
      </div>
    </section>
    <IntroPlayer
      v-else
      :key="`${view.kind}:${switchGeneration}`"
      v-model:muted="isMuted"
      :intro="intro !== null"
      skippable
      :intro-theme="intro ? introTheme : null"
      :total-stops="totalStops"
      :type-label="intro?.typeLabel ?? ''"
      :title="intro?.title ?? ''"
      :hint="intro?.hint ?? ''"
      :start-label="t('play.intro.start')"
      :skip-label="t('play.intro.skip')"
      :enter-fullscreen-label="t('play.intro.fullscreen')"
      :exit-fullscreen-label="t('play.intro.exitFullscreen')"
      :scroll-down-label="t('play.intro.scrollDown')"
      :unmute-label="t('play.intro.unmute')"
      :mute-label="t('play.intro.mute')"
      :rules="rules"
      :rules-note="view.kind === 'flippairs' || view.kind === 'puzzle' ? '' : t('play.rules.grading')"
      :rules-label="t('play.rules.open')"
      :rules-close-label="t('play.rules.close')"
    >
      <component
        :is="view.component"
        v-if="view.kind === 'puzzle'"
        :initial="view.initial"
      />
      <component
        :is="view.component"
        v-else-if="view.kind !== 'notFound' && view.kind !== 'failed' && activeSource"
        :source="activeSource"
        :initial="view.initial"
      />
      <section v-else-if="view.kind === 'notFound'" class="play-page">
        <div class="play-page__status">
          <p class="play-page__alert" role="alert">{{ t('play.notFound') }}</p>
        </div>
      </section>
      <section v-else class="play-page">
        <div class="play-page__status">
          <p class="play-page__alert" role="alert">{{ t('play.failed') }}</p>
          <button class="play-page__button" type="button" @click="reload">{{ t('play.retry') }}</button>
        </div>
      </section>
    </IntroPlayer>
    <PlayPanel
      v-if="intro && source"
      v-model:intro-theme="introTheme"
      :title="intro.title"
      :source="source"
      :original-type="originalType"
      :active-template="activeTemplate"
      :compatible-templates="compatibleTemplates"
      :is-switching-template="isSwitchingTemplate"
      :switch-error="switchError"
      @switch-template="onSwitchTemplate"
    />
  </div>
</template>

<script setup lang="ts">
import { parseQuizSlug, slugifyTitle } from '@nataskium/shared/library'
import { libraryQuizPath } from '@nataskium/shared/routes'
import { DEFAULT_INTRO_THEME_KEY, type ActivityKind, type IntroThemeKey } from '@nataskium/shared/schemas'
import { computed, markRaw, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { navigateTo, useI18n, useLocalePath, useRoute, useSeoMeta } from '#imports'
import { authorizedRequest, restoreSession, useAuthStore } from '@/features/auth'
import type { PlayAnagramResponse } from '@/entities/anagram'
import type { PlayComboResponse } from '@/entities/combo'
import type { PlayCrosswordResponse } from '@/entities/crossword'
import type { PlayFillBlanksResponse } from '@/entities/fill-blanks'
import type { PlayFlipPairsResponse } from '@/entities/flip-pairs'
import type { PlayGroupSortResponse } from '@/entities/group-sort'
import type { PlayMatchingResponse } from '@/entities/matching'
import type { PlayMissingLettersResponse } from '@/entities/missing-letters'
import type { PlayPuzzleResponse } from '@/entities/puzzle'
import type { PlayRankOrderResponse } from '@/entities/rank-order'
import type { PlayShortAnswerResponse } from '@/entities/short-answer'
import type { PlayTrueFalseResponse } from '@/entities/true-false'
import type { PlayWordSearchResponse } from '@/entities/word-search'
import { type PlayActivityResponse, type PlayQuizResponse, playApi, usePlayLocaleRedirect } from '@/entities/quiz'
import { ApiError, assertNever, isPlaySourceValid, type PlaySource } from '@/shared'
import { IntroPlayer } from '@/widgets/intro-player'
import { PlayPanel } from '@/widgets/play-panel'

type PlayWidgetComponent<TInitial, TSource extends PlaySource | null = PlaySource> = Component<{
  source: TSource
  initial?: TInitial
}>
type PlayLoaders = {
  quiz: () => Promise<PlayWidgetComponent<PlayQuizResponse, PlaySource | null>>
  matching: () => Promise<PlayWidgetComponent<PlayMatchingResponse>>
  truefalse: () => Promise<PlayWidgetComponent<PlayTrueFalseResponse>>
  fillblanks: () => Promise<PlayWidgetComponent<PlayFillBlanksResponse>>
  groupsort: () => Promise<PlayWidgetComponent<PlayGroupSortResponse>>
  anagram: () => Promise<PlayWidgetComponent<PlayAnagramResponse>>
  flippairs: () => Promise<PlayWidgetComponent<PlayFlipPairsResponse>>
  crossword: () => Promise<PlayWidgetComponent<PlayCrosswordResponse>>
  wordsearch: () => Promise<PlayWidgetComponent<PlayWordSearchResponse>>
  rankorder: () => Promise<PlayWidgetComponent<PlayRankOrderResponse>>
  shortanswer: () => Promise<PlayWidgetComponent<PlayShortAnswerResponse>>
  missingletters: () => Promise<PlayWidgetComponent<PlayMissingLettersResponse>>
  puzzle: () => Promise<Component<{ initial?: PlayPuzzleResponse }>>
  combo: () => Promise<PlayWidgetComponent<PlayComboResponse>>
}

const PLAY_LOADERS = {
  quiz: async () => (await import('@/widgets/quiz-play')).QuizPlay,
  matching: async () => (await import('@/widgets/matching-play')).MatchingPlay,
  truefalse: async () => (await import('@/widgets/true-false-play')).TrueFalsePlay,
  fillblanks: async () => (await import('@/widgets/fill-blanks-play')).FillBlanksPlay,
  groupsort: async () => (await import('@/widgets/group-sort-play')).GroupSortPlay,
  anagram: async () => (await import('@/widgets/anagram-play')).AnagramPlay,
  flippairs: async () => (await import('@/widgets/flip-pairs-play')).FlipPairsPlay,
  crossword: async () => (await import('@/widgets/crossword-play')).CrosswordPlay,
  wordsearch: async () => (await import('@/widgets/word-search-play')).WordSearchPlay,
  rankorder: async () => (await import('@/widgets/rank-order-play')).RankOrderPlay,
  shortanswer: async () => (await import('@/widgets/short-answer-play')).ShortAnswerPlay,
  missingletters: async () => (await import('@/widgets/missing-letters-play')).MissingLettersPlay,
  puzzle: async () => (await import('@/widgets/puzzle-play')).PuzzlePlay,
  combo: async () => (await import('@/widgets/combo-play')).ComboPlay,
} as const satisfies PlayLoaders

const NOT_FOUND_STATUS = 404
const UNAUTHORIZED_STATUS = 401

type PlayView =
  | { kind: 'loading' }
  | { kind: 'notFound' }
  | { kind: 'failed' }
  | { kind: 'quiz'; initial: PlayQuizResponse; component: Component }
  | { kind: 'matching'; initial: PlayMatchingResponse; component: Component }
  | { kind: 'truefalse'; initial: PlayTrueFalseResponse; component: Component }
  | { kind: 'fillblanks'; initial: PlayFillBlanksResponse; component: Component }
  | { kind: 'groupsort'; initial: PlayGroupSortResponse; component: Component }
  | { kind: 'anagram'; initial: PlayAnagramResponse; component: Component }
  | { kind: 'flippairs'; initial: PlayFlipPairsResponse; component: Component }
  | { kind: 'crossword'; initial: PlayCrosswordResponse; component: Component }
  | { kind: 'wordsearch'; initial: PlayWordSearchResponse; component: Component }
  | { kind: 'rankorder'; initial: PlayRankOrderResponse; component: Component }
  | { kind: 'shortanswer'; initial: PlayShortAnswerResponse; component: Component }
  | { kind: 'missingletters'; initial: PlayMissingLettersResponse; component: Component }
  | { kind: 'puzzle'; initial: PlayPuzzleResponse; component: Component }
  | { kind: 'combo'; initial: PlayComboResponse; component: Component }

// Адрес страницы: ссылка учителя /play/<token> или задание библиотеки /library/quiz/<номер>-<slug>
type PlayAddress = { kind: 'share'; token: string } | { kind: 'library'; slug: string }

const props = defineProps<{ address: PlayAddress }>()

const { t } = useI18n()
const { redirect } = usePlayLocaleRedirect()
const route = useRoute()
const localePath = useLocalePath()
const auth = useAuthStore()

function toSource(address: PlayAddress): PlaySource | null {
  if (address.kind === 'share') return { kind: 'share', token: address.token }
  const parsed = parseQuizSlug(address.slug)
  return parsed === null ? null : { kind: 'library', number: parsed.number }
}

// Источник берётся один раз: после исправления slug (replace) номер тот же, страница не пересоздаётся и не перезагружает игру
const source = toSource(props.address)
const view = ref<PlayView>({ kind: 'loading' })
// Стиль выбрал учитель; ученик может сменить его, но только пока открыта страница — выбор нигде не хранится
const introTheme = ref<IntroThemeKey>(DEFAULT_INTRO_THEME_KEY)

// Состояние переключения шаблона «на лету» (только для библиотеки и учителя-владельца)
const originalType = ref<ActivityKind | null>(null)
const activeTemplate = ref<ActivityKind | null>(null)
const compatibleTemplates = ref<ActivityKind[]>([])
const switchGeneration = ref(0)
const isMuted = ref(false)
const isSwitchingTemplate = ref(false)
const switchError = ref('')

const activeSource = computed<PlaySource | null>(() => {
  if (source === null) return null
  const isSwitched =
    originalType.value !== null && activeTemplate.value !== null && activeTemplate.value !== originalType.value
  if (!isSwitched || activeTemplate.value === null) return source
  if (source.kind === 'library') {
    return {
      kind: 'library',
      number: source.number,
      template: activeTemplate.value,
      ...(auth.isAuthenticated ? { authorize: authorizedRequest } : {}),
    }
  }
  return { kind: 'share', token: source.token, template: activeTemplate.value, authorize: authorizedRequest }
})

// Интро только у загруженного задания: у загрузки и ошибок нет названия, они показываются без интро
const intro = computed(() => {
  const current = view.value
  switch (current.kind) {
    case 'loading':
    case 'notFound':
    case 'failed':
      return null
    case 'quiz':
      return { typeLabel: t('play.intro.quizType'), title: current.initial.quiz.title, hint: t('play.intro.quizHint') }
    case 'matching':
      return { typeLabel: t('play.intro.matchingType'), title: current.initial.matching.title, hint: t('play.intro.matchingHint') }
    case 'truefalse':
      return { typeLabel: t('play.intro.trueFalseType'), title: current.initial.trueFalse.title, hint: t('play.intro.trueFalseHint') }
    case 'fillblanks':
      return { typeLabel: t('play.intro.fillBlanksType'), title: current.initial.title, hint: t('play.intro.fillBlanksHint') }
    case 'groupsort':
      return { typeLabel: t('play.intro.groupSortType'), title: current.initial.title, hint: t('play.intro.groupSortHint') }
    case 'anagram':
      return { typeLabel: t('play.intro.anagramType'), title: current.initial.title, hint: t('play.intro.anagramHint') }
    case 'flippairs':
      return { typeLabel: t('play.intro.flipPairsType'), title: current.initial.title, hint: t('play.intro.flipPairsHint') }
    case 'crossword':
      return { typeLabel: t('play.intro.crosswordType'), title: current.initial.title, hint: t('play.intro.crosswordHint') }
    case 'wordsearch':
      return { typeLabel: t('play.intro.wordSearchType'), title: current.initial.title, hint: t('play.intro.wordSearchHint') }
    case 'rankorder':
      return { typeLabel: t('play.intro.rankOrderType'), title: current.initial.title, hint: t('play.intro.rankOrderHint') }
    case 'shortanswer':
      return { typeLabel: t('play.intro.shortAnswerType'), title: current.initial.title, hint: t('play.intro.shortAnswerHint') }
    case 'missingletters':
      return { typeLabel: t('play.intro.missingLettersType'), title: current.initial.title, hint: t('play.intro.missingLettersHint') }
    case 'puzzle':
      return { typeLabel: t('gameTypes.puzzle.name'), title: current.initial.title, hint: t('play.intro.puzzleHint') }
    case 'combo':
      return { typeLabel: t('play.intro.comboType'), title: current.initial.title, hint: t('play.intro.comboHint') }
    default:
      return assertNever(current)
  }
})

// Only formats which move between separate cards have more than one street stop.
const totalStops = computed(() => {
  const current = view.value
  switch (current.kind) {
    case 'quiz': return current.initial.quiz.questions.length
    case 'truefalse': return current.initial.trueFalse.statements.length
    case 'anagram': return current.initial.items.length
    case 'shortanswer': return current.initial.questions.length
    case 'missingletters': {
      const content = current.initial.content
      return content.format === 'words' ? content.items.length : 1
    }
    case 'combo': return current.initial.blocks.length
    default: return 1
  }
})

// Шаги «Как играть» для типа задания; у загрузки и ошибок правил нет
const RULES_KEYS = {
  quiz: 'quiz',
  matching: 'matching',
  truefalse: 'trueFalse',
  fillblanks: 'fillBlanks',
  groupsort: 'groupSort',
  anagram: 'anagram',
  flippairs: 'flipPairs',
  crossword: 'crossword',
  wordsearch: 'wordSearch',
  rankorder: 'rankOrder',
  shortanswer: 'shortAnswer',
  missingletters: 'missingLetters',
  puzzle: 'puzzle',
  combo: 'combo',
} as const satisfies Record<ActivityKind, string>

const rules = computed(() => {
  const current = view.value
  if (current.kind === 'loading' || current.kind === 'notFound' || current.kind === 'failed') return []
  const key = RULES_KEYS[current.kind]
  return [t(`play.rules.${key}.step1`), t(`play.rules.${key}.step2`), t(`play.rules.${key}.step3`)]
})

useSeoMeta({ robots: 'noindex, nofollow' })

let unmounted = false
let isLoading = false
let switchSeq = 0
let refreshSeq = 0
let hasSignedOut = false

onBeforeUnmount(() => {
  unmounted = true
})

function responseToView(response: PlayActivityResponse, playComponent: Component): PlayView {
  const component = markRaw(playComponent)
  switch (response.type) {
    case 'quiz':
      return { kind: 'quiz', initial: response, component }
    case 'matching':
      return { kind: 'matching', initial: response, component }
    case 'truefalse':
      return { kind: 'truefalse', initial: response, component }
    case 'fillblanks':
      return { kind: 'fillblanks', initial: response, component }
    case 'groupsort':
      return { kind: 'groupsort', initial: response, component }
    case 'anagram':
      return { kind: 'anagram', initial: response, component }
    case 'flippairs':
      return { kind: 'flippairs', initial: response, component }
    case 'crossword':
      return { kind: 'crossword', initial: response, component }
    case 'wordsearch':
      return { kind: 'wordsearch', initial: response, component }
    case 'rankorder':
      return { kind: 'rankorder', initial: response, component }
    case 'shortanswer':
      return { kind: 'shortanswer', initial: response, component }
    case 'missingletters':
      return { kind: 'missingletters', initial: response, component }
    case 'puzzle':
      return { kind: 'puzzle', initial: response, component }
    case 'combo':
      return { kind: 'combo', initial: response, component }
    default:
      return assertNever(response)
  }
}

async function fetchInitialResponse(from: PlaySource): Promise<PlayActivityResponse> {
  if (auth.isAuthenticated) {
    try {
      return await playApi.get({ ...from, authorize: authorizedRequest })
    } catch (error) {
      // Если сессия истекла во время открытия ссылки, загружаем страницу анонимно как обычный учащийся
      if (error instanceof ApiError && error.status === UNAUTHORIZED_STATUS) {
        return playApi.get(from)
      }
      throw error
    }
  }
  return playApi.get(from)
}

// Один адрес для задания любого типа: тип известен только из ответа GET.
// Ошибки первой загрузки обрабатываются здесь, чтобы повтор снова прошёл через диспетчер всех типов
async function reload(): Promise<void> {
  if (isLoading || unmounted) return
  isLoading = true
  let wasAuthenticated: boolean | undefined
  view.value = { kind: 'loading' }
  switchError.value = ''
  try {
    if (!isPlaySourceValid(source)) {
      view.value = { kind: 'notFound' }
      return
    }
    // Для учащихся без флага входа restoreSession завершается мгновенно без сетевых запросов
    await restoreSession()
    if (unmounted) return
    wasAuthenticated = auth.isAuthenticated
    const response = await fetchInitialResponse(source)
    if (unmounted) return

    const playComponent = await PLAY_LOADERS[response.type]()
    if (unmounted) return

    const loaded = responseToView(response, playComponent)
    view.value = loaded
    introTheme.value = teacherTheme(loaded)
    originalType.value = response.originalType ?? response.type
    activeTemplate.value = response.type
    compatibleTemplates.value = response.compatibleTemplates ?? []

    if (source.kind === 'library' && intro.value) await fixLibrarySlug(source.number, intro.value.title)
  } catch (error) {
    if (unmounted) return
    view.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? { kind: 'notFound' } : { kind: 'failed' }
  } finally {
    isLoading = false
    if (!unmounted && 'initial' in view.value && wasAuthenticated !== auth.isAuthenticated) void refreshTemplates()
  }
}

async function onSwitchTemplate(target: ActivityKind): Promise<void> {
  if (source === null || originalType.value === null || target === activeTemplate.value) return
  const seq = ++switchSeq
  isSwitchingTemplate.value = true
  switchError.value = ''

  const wasAuthenticated = auth.isAuthenticated
  const isReturningToOriginal = target === originalType.value
  const requestSource: PlaySource =
    source.kind === 'library'
      ? {
          kind: 'library',
          number: source.number,
          ...(isReturningToOriginal ? {} : { template: target }),
          ...(auth.isAuthenticated ? { authorize: authorizedRequest } : {}),
        }
      : {
          kind: 'share',
          token: source.token,
          ...(isReturningToOriginal ? {} : { template: target }),
          ...(auth.isAuthenticated ? { authorize: authorizedRequest } : {}),
        }

  try {
    const response = await playApi.get(requestSource)
    if (unmounted || seq !== switchSeq) return
    const playComponent = await PLAY_LOADERS[response.type]()
    if (unmounted || seq !== switchSeq) return
    view.value = responseToView(response, playComponent)
    activeTemplate.value = response.type
    if (response.compatibleTemplates) compatibleTemplates.value = response.compatibleTemplates
    switchGeneration.value += 1
  } catch (error) {
    if (unmounted || seq !== switchSeq) return
    switchError.value = t(needsSignIn(error) ? 'playPanel.signedOut' : 'playPanel.switchError')
  } finally {
    if (!unmounted && seq === switchSeq) {
      isSwitchingTemplate.value = false
      if (wasAuthenticated !== auth.isAuthenticated) void refreshTemplates()
    }
  }
}

// После выхода шаблон, закрытый для гостя, отвечает 404
function needsSignIn(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  if (error.status === UNAUTHORIZED_STATUS) return true
  return source?.kind === 'library' && hasSignedOut && error.status === NOT_FOUND_STATUS
}

// Гостю в библиотеке доступны не все шаблоны: после выхода или входа (в том числе в другой вкладке) список другой
async function refreshTemplates(): Promise<void> {
  // Растёт и при выходе ниже: ответ, запрошенный до смены входа, уже не подходит
  const seq = ++refreshSeq
  if (source?.kind !== 'library' || originalType.value === null || isLoading) return
  // Список обновит само переключение, когда закончится
  if (isSwitchingTemplate.value) return
  try {
    const response = await playApi.get({ ...source, ...(auth.isAuthenticated ? { authorize: authorizedRequest } : {}) })
    if (unmounted || seq !== refreshSeq) return
    compatibleTemplates.value = response.compatibleTemplates ?? []
    const active = activeTemplate.value
    const isAvailable = active === null || active === originalType.value || compatibleTemplates.value.includes(active)
    if (!isAvailable) switchError.value = t('playPanel.signedOut')
    else if (auth.isAuthenticated) switchError.value = ''
  } catch {
    // Игра продолжается со старым списком; о недоступном шаблоне сообщит само переключение
  }
}

watch(() => auth.isAuthenticated, (isAuthenticated) => {
  hasSignedOut = !isAuthenticated
  void refreshTemplates()
})

// Ссылка учителя: язык выбирается по браузеру до загрузки, после перехода на адрес другого языка страница загрузит
// задание заново. В библиотеке язык уже выбрал сам пользователь сайта — его не перебиваем
onMounted(async () => {
  if (props.address.kind === 'share' && (await redirect())) return
  if (unmounted) return
  await reload()
})

// Устаревший или неполный slug заменяется адресом из текущего названия; ключ страницы — номер, поэтому игра не перезапускается.
// params.slug уже раскодирован роутером: сравнение с кириллическим slug без лишнего перехода
async function fixLibrarySlug(number: number, title: string): Promise<void> {
  if (unmounted) return
  if (String(route.params.slug) === `${number}-${slugifyTitle(title)}`) return
  await navigateTo({ path: localePath(libraryQuizPath(number, title)), query: route.query, hash: route.hash }, { replace: true })
}

function teacherTheme(current: PlayView): IntroThemeKey {
  switch (current.kind) {
    case 'loading':
    case 'notFound':
    case 'failed':
      return DEFAULT_INTRO_THEME_KEY
    case 'quiz':
      return current.initial.quiz.introTheme
    case 'matching':
      return current.initial.matching.introTheme
    case 'truefalse':
      return current.initial.trueFalse.introTheme
    case 'fillblanks':
    case 'groupsort':
    case 'anagram':
    case 'flippairs':
    case 'crossword':
    case 'wordsearch':
    case 'rankorder':
    case 'shortanswer':
    case 'missingletters':
    case 'puzzle':
    case 'combo':
      return current.initial.introTheme
    default:
      return assertNever(current)
  }
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

// Пока задания нет, подвал не должен подойти к экрану ближе запаса useOffscreenPause (50%): иначе зря скачается город
.play-page-root--loading {
  min-height: 150vh;
}

.play-page {
  display: flex;
  flex-direction: column;
  padding: 8px var(--gutter) 24px;
  color: var(--g-text);
}

.play-page__message {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.play-page__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.play-page__alert {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 700;
    line-height: 1;
  }
}

.play-page__button {
  @include play-secondary;
}
</style>
