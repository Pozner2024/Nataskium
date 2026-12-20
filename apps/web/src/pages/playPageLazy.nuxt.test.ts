import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playApi } from '@/entities/quiz'
import { PlayPanel } from '@/widgets/play-panel'
import PlayPage from './PlayPage.vue'

const { navigateToMock, state } = vi.hoisted(() => ({
  navigateToMock: vi.fn(),
  state: { failQuizChunk: false, failMatchingChunk: false },
}))

mockNuxtImport('navigateTo', () => navigateToMock)

vi.mock('@/entities/quiz', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/quiz')>()),
  playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() },
}))

vi.mock('@/widgets/quiz-play', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/widgets/quiz-play')>()
  return {
    get QuizPlay() {
      if (state.failQuizChunk) throw new TypeError('Failed to fetch dynamically imported module')
      return actual.QuizPlay
    },
  }
})

vi.mock('@/widgets/matching-play', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/widgets/matching-play')>()
  return {
    get MatchingPlay() {
      if (state.failMatchingChunk) throw new TypeError('Failed to fetch dynamically imported module')
      return actual.MatchingPlay
    },
  }
})

const TOKEN = 'abcdefghijklmnopqrstuv'

const QUIZ = {
  type: 'quiz' as const,
  originalType: 'quiz' as const,
  compatibleTemplates: ['quiz' as const, 'matching' as const, 'truefalse' as const],
  quiz: {
    title: 'Столицы',
    showAnswers: false,
    timer: { mode: 'none' as const },
    version: 'v1',
    introTheme: 'nataskium-night' as const,
    questions: [{ text: 'Столица Франции?', imageUrl: null, options: [{ text: 'Париж', imageUrl: null }, { text: 'Рим', imageUrl: null }], selectCount: 1 }],
  },
}

const MATCHING = {
  type: 'matching' as const,
  originalType: 'quiz' as const,
  compatibleTemplates: ['quiz' as const, 'matching' as const, 'truefalse' as const],
  matching: {
    title: 'Столицы',
    showAnswers: false,
    version: 'v1',
    introTheme: 'nataskium-night' as const,
    timer: { mode: 'none' as const },
    definitions: ['Франция'],
    terms: ['Париж'],
  },
}

const TRUE_FALSE = {
  type: 'truefalse' as const,
  originalType: 'quiz' as const,
  compatibleTemplates: ['quiz' as const, 'matching' as const, 'truefalse' as const],
  trueFalse: {
    title: 'Столицы',
    showAnswers: false,
    version: 'v1',
    introTheme: 'nataskium-night' as const,
    timer: { mode: 'none' as const },
    statements: ['Париж — столица Франции'],
  },
}

let wrapper: VueWrapper | undefined

function skipIntroAnimation() {
  const realMatchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query.includes('prefers-reduced-motion') ? ({ matches: true, media: query } as MediaQueryList) : realMatchMedia(query),
  )
}

async function startLoadedGame(page: VueWrapper) {
  await vi.waitFor(() => expect(page.find('.intro-player__start-button').exists()).toBe(true))
  await page.get('.intro-player__start-button').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.resetAllMocks()
  state.failQuizChunk = false
  state.failMatchingChunk = false
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ru-RU'])
  skipIntroAnimation()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

describe('PlayPage: ленивая загрузка игровых чанков', () => {
  it('сбой загрузки чанка игры показывает экран ошибки и позволяет повторить', async () => {
    state.failQuizChunk = true
    vi.mocked(playApi.get).mockResolvedValue(QUIZ)

    wrapper = await mountSuspended(PlayPage, {
      props: { address: { kind: 'share', token: TOKEN } },
      route: `/play/${TOKEN}`,
    })
    await vi.waitFor(() => expect(wrapper?.find('.play-page__button').exists()).toBe(true))
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)

    state.failQuizChunk = false
    await wrapper.get('.play-page__button').trigger('click')
    await startLoadedGame(wrapper)

    expect(wrapper.find('h1').text()).toBe('Столица Франции?')
  })

  it('сбой чанка при смене шаблона сохраняет игру, а повтор очищает ошибку и открывает новый шаблон', async () => {
    vi.mocked(playApi.get)
      .mockResolvedValueOnce(QUIZ)
      .mockResolvedValueOnce(MATCHING)
      .mockResolvedValueOnce(MATCHING)
    state.failMatchingChunk = true

    wrapper = await mountSuspended(PlayPage, {
      props: { address: { kind: 'library', slug: '12-capitals' } },
      route: '/library/quiz/12-capitals',
    })
    await startLoadedGame(wrapper)
    expect(wrapper.find('h1').text()).toBe('Столица Франции?')

    const findMatchingInput = () => wrapper!.get('input.play-panel__template-input[value="matching"]')

    await findMatchingInput().trigger('change')
    await vi.waitFor(() => expect(wrapper?.find('.play-panel__switch-error').exists()).toBe(true))
    expect(wrapper.find('h1').text()).toBe('Столица Франции?')

    state.failMatchingChunk = false
    await findMatchingInput().trigger('change')
    await vi.waitFor(() => expect(wrapper?.find('.play-panel__switch-error').exists()).toBe(false))
    await startLoadedGame(wrapper)

    expect(wrapper.find('.matching-play').exists()).toBe(true)
  })

  it('гонка переключения шаблонов: запоздавший ответ первого переключения не перезаписывает второй шаблон', async () => {
    let resolveSlowMatching!: (value: typeof MATCHING) => void
    const slowMatching = new Promise<typeof MATCHING>((resolve) => { resolveSlowMatching = resolve })

    vi.mocked(playApi.get)
      .mockResolvedValueOnce(QUIZ)
      .mockReturnValueOnce(slowMatching)
      .mockResolvedValueOnce(TRUE_FALSE)

    wrapper = await mountSuspended(PlayPage, {
      props: { address: { kind: 'library', slug: '12-capitals' } },
      route: '/library/quiz/12-capitals',
    })
    await startLoadedGame(wrapper)

    const panel = wrapper.findComponent(PlayPanel)
    panel.vm.$emit('switchTemplate', 'matching')
    panel.vm.$emit('switchTemplate', 'truefalse')
    await startLoadedGame(wrapper)
    expect(wrapper.find('.true-false-play').exists()).toBe(true)

    resolveSlowMatching(MATCHING)
    await flushPromises()
    expect(wrapper.find('.true-false-play').exists()).toBe(true)
    expect(wrapper.find('.matching-play').exists()).toBe(false)
  })

  it('unmount до ответа переключения шаблона не подгружает новый чанк и не бросает ошибок', async () => {
    let resolveSlowMatching!: (value: typeof MATCHING) => void
    const slowMatching = new Promise<typeof MATCHING>((resolve) => { resolveSlowMatching = resolve })

    vi.mocked(playApi.get)
      .mockResolvedValueOnce(QUIZ)
      .mockReturnValueOnce(slowMatching)

    wrapper = await mountSuspended(PlayPage, {
      props: { address: { kind: 'library', slug: '12-capitals' } },
      route: '/library/quiz/12-capitals',
    })
    await startLoadedGame(wrapper)

    const matchingInput = wrapper.get('input.play-panel__template-input[value="matching"]')
    await matchingInput.trigger('change')

    state.failMatchingChunk = true
    wrapper.unmount()
    resolveSlowMatching(MATCHING)
    await flushPromises()

    expect(playApi.get).toHaveBeenCalledTimes(2)
  })
})
