import type { IntroThemeKey } from '@nataskium/shared/schemas'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restoreSession, useAuthStore } from '@/features/auth'
import { libraryApi } from '@/entities/library'
import { quizApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import { PlayPanel } from '@/widgets/play-panel'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

// Проверка сессии подменена: панель проверяется для гостя и для учителя без запросов
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  restoreSession: vi.fn(),
}))

const TOKEN = 'abcdefghijklmnopqrstuv'
const SOURCE = { kind: 'share', token: TOKEN } as const
const TEACHER = { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false }
const mounted: { unmount: () => void }[] = []
let showStyles: () => void = () => {}
let isStylesNear = true

async function mountPanel(introTheme: IntroThemeKey = 'nataskium-night') {
  const wrapper = await mountSuspended(PlayPanel, { props: { title: 'Столицы', source: SOURCE, introTheme }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function mountLibraryPanel(route: string) {
  const wrapper = await mountSuspended(PlayPanel, {
    props: { title: 'Столицы', source: { kind: 'library', number: 12 }, introTheme: 'nataskium-night' },
    attachTo: document.body,
    route,
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPanel>>

const gear = (wrapper: Wrapper) => wrapper.get('[aria-label="Настройки"]')

beforeEach(() => {
  navigateToMock.mockReset()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(notify: (entries: Partial<IntersectionObserverEntry>[]) => void) {
      this.show = () => notify([{ isIntersecting: true }])
    }
    show: () => void
    observe(target: Element) {
      if (!target.matches('.play-panel__styles')) return
      showStyles = this.show
      if (isStylesNear) showStyles()
    }
    unobserve() {}
    disconnect() {}
  })
  vi.mocked(restoreSession).mockResolvedValue(undefined)
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  useAuthStore().clearSession()
  isStylesNear = true
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PlayPanel: «Настройки»', () => {
  it('кнопка-шестерёнка: подпись в aria-label и title, видимого текста нет, иконка скрыта от скринридера', async () => {
    const wrapper = await mountPanel()
    const button = gear(wrapper)
    expect(button.attributes('title')).toBe('Настройки')
    expect(button.text()).toBe('')
    expect(button.get('svg').attributes('aria-hidden')).toBe('true')
  })

  it('шестерёнка вне ряда кнопок «Создать задание» / «Поделиться с учащимися»', async () => {
    const wrapper = await mountPanel()
    const actions = wrapper.get('.play-panel__actions')
    expect(actions.findAll('button').map((button) => button.text())).toEqual(['Создать задание', 'Поделиться с учащимися'])
    expect(actions.find('[aria-label="Настройки"]').exists()).toBe(false)
    expect(wrapper.get('.play-panel__settings').find('[aria-label="Настройки"]').exists()).toBe(true)
  })

  it('открывает и закрывает меню; ссылка и QR-код активны, «Встроить» отключён', async () => {
    const wrapper = await mountPanel()
    expect(gear(wrapper).attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('#play-panel-settings').exists()).toBe(false)

    await gear(wrapper).trigger('click')
    expect(gear(wrapper).attributes('aria-expanded')).toBe('true')
    expect(gear(wrapper).attributes('aria-controls')).toBe('play-panel-settings')
    const items = wrapper.get('#play-panel-settings').findAll('button')
    expect(items.map((item) => item.text())).toEqual(['Скопировать ссылку', 'Скачать QR-код', 'Встроить скоро'])
    expect(items[0]!.attributes('disabled')).toBeUndefined()
    expect(items[1]!.attributes('disabled')).toBeUndefined()
    expect(items[2]!.attributes('disabled')).toBeDefined()

    await gear(wrapper).trigger('click')
    expect(wrapper.find('#play-panel-settings').exists()).toBe(false)
    expect(gear(wrapper).attributes('aria-expanded')).toBe('false')
  })
})

describe('PlayPanel: визуальный стиль', () => {
  it('по превью на каждый стиль: тон тёмный и светлый, превью скрыто от скринридера, название видно', async () => {
    const wrapper = await mountPanel()
    const styles = wrapper.findAll('.play-panel__style')
    expect(styles).toHaveLength(18)
    expect(styles.map((style) => style.get('.play-panel__style-name').text())).toEqual([
      'Nataskium: ночь',
      'Nataskium: день',
      'Теория вероятностей: светлая',
      'Теория вероятностей: тёмная',
      'Стереометрия',
      'Механика',
      'Природа света',
      'Вселенная',
      'Матрица',
      'Числовой код',
      'Пески времени',
      'Кристаллизация',
      'За пределами страницы',
      'Бабочка',
      'Солнечный стол',
      'Цветение',
      'Механизм знаний',
      'Меловая доска',
    ])
    const previews = styles.map((style) => style.get('.intro-theme-preview'))
    expect(previews[0]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[1]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[2]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[3]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[4]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[5]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[6]!.classes()).toContain('intro-theme-preview--light')
    for (const [index, key] of ['universe', 'matrix', 'cube', 'sands-of-time', 'crystallization', 'beyond-the-page'].entries()) {
      expect(previews[index + 7]!.classes()).toContain('intro-theme-preview--dark')
      expect(previews[index + 7]!.classes()).toContain(`intro-theme-preview--${key}`)
    }
    expect(previews[13]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[13]!.classes()).toContain('intro-theme-preview--butterfly')
    expect(previews[14]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[14]!.classes()).toContain('intro-theme-preview--sunny-desk')
    expect(previews[15]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[15]!.classes()).toContain('intro-theme-preview--blossom')
    expect(previews[16]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[16]!.classes()).toContain('intro-theme-preview--knowledge-engine')
    expect(previews[17]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[17]!.classes()).toContain('intro-theme-preview--chalkboard')
    for (const preview of previews) expect(preview.attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('.play-panel__swatch').exists()).toBe(false)
  })

  it('превью — картинка стиля с мини-обложкой: бейдж, название и кнопка', async () => {
    const wrapper = await mountPanel()
    const previews = wrapper.findAll('.intro-theme-preview')
    const images = previews.map((preview) => preview.get('.intro-theme-preview__image').attributes('src'))
    expect(new Set(images).size).toBe(previews.length)
    expect(previews[0]!.findAll('.intro-theme-preview__cover i')).toHaveLength(3)
  })

  it('выбранный стиль отмечен, выбор другого обновляет модель', async () => {
    const wrapper = await mountPanel('nataskium-day')
    const radios = wrapper.findAll<HTMLInputElement>('.play-panel__style-input')
    expect(radios.map((radio) => radio.element.checked)).toEqual([false, true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false])
    expect(wrapper.get('.play-panel__legend').text()).toBe('Визуальный стиль')

    await radios[0]!.setValue(true)

    expect(wrapper.emitted('update:introTheme')?.[0]).toEqual(['nataskium-night'])
    await radios[9]!.setValue(true)
    expect(wrapper.emitted('update:introTheme')?.at(-1)).toEqual(['cube'])
    await radios[12]!.setValue(true)
    expect(wrapper.emitted('update:introTheme')?.at(-1)).toEqual(['beyond-the-page'])
    await radios[15]!.setValue(true)
    expect(wrapper.emitted('update:introTheme')?.at(-1)).toEqual(['blossom'])
    await radios[16]!.setValue(true)
    expect(wrapper.emitted('update:introTheme')?.at(-1)).toEqual(['knowledge-engine'])
    await radios[17]!.setValue(true)
    expect(wrapper.emitted('update:introTheme')?.at(-1)).toEqual(['chalkboard'])
  })
})

describe('PlayPanel: ссылка и создание', () => {
  it('«Поделиться с учащимися» открывает диалог и копирует ссылку задания', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard)
    const wrapper = await mountPanel()

    await wrapper.findAll('.play-panel__actions button')[1]!.trigger('click')
    await flushPromises()
    await wrapper.get('.share-dialog__action').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/play/${TOKEN}`)
    expect(wrapper.get('.share-dialog__live').text()).toBe('Ссылка скопирована')
  })

  it('библиотека: копируется адрес задания библиотеки на текущем языке, без shareToken', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard)
    const wrapper = await mountLibraryPanel('/en/library/quiz/12-old')

    await wrapper.findAll('.play-panel__actions button')[1]!.trigger('click')
    await flushPromises()
    await wrapper.get('.share-dialog__action').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledTimes(1)
    expect(decodeURIComponent(String(writeText.mock.calls[0]?.[0]))).toBe(`${window.location.origin}/en/library/quiz/12-столицы`)
    expect(wrapper.get('.share-dialog__live').text()).toBe('Link copied')
  })

  it('библиотека на языке по умолчанию: адрес без языкового префикса', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard)
    const wrapper = await mountLibraryPanel('/library/quiz/12-old')

    await wrapper.findAll('.play-panel__actions button')[1]!.trigger('click')
    await flushPromises()
    await wrapper.get('.share-dialog__action').trigger('click')
    await flushPromises()

    expect(decodeURIComponent(String(writeText.mock.calls[0]?.[0]))).toBe(`${window.location.origin}/library/quiz/12-столицы`)
  })

  it('копирование не удалось — сообщение об ошибке', async () => {
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText: vi.fn().mockRejectedValue(new Error('denied')) } as unknown as Clipboard)
    const wrapper = await mountPanel()

    await wrapper.findAll('.play-panel__actions button')[1]!.trigger('click')
    await flushPromises()
    await wrapper.get('.share-dialog__action').trigger('click')
    await flushPromises()

    expect(wrapper.get('.share-dialog__live').text()).toBe('Не получилось скопировать')
  })

  it('гость: «Создать задание» открывает окно входа, перехода нет', async () => {
    const wrapper = await mountPanel()
    await wrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect(navigateToMock).not.toHaveBeenCalled()
    const loginDialog = wrapper.findAll('dialog')[1]!
    expect((loginDialog.element as HTMLDialogElement).open).toBe(true)
    expect(loginDialog.get('.app-dialog__title').text()).toBe('Войдите, чтобы создать задание')
  })

  it('учитель: «Создать задание» ведёт к созданию', async () => {
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    const wrapper = await mountPanel()
    await wrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect(navigateToMock).toHaveBeenCalledOnce()
  })

  it('меню настроек закрывается по Escape и по клику вне меню', async () => {
    const wrapper = await mountPanel()
    const toggle = wrapper.get('.play-panel__button--icon')

    await toggle.trigger('click')
    expect(wrapper.find('.play-panel__menu').exists()).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.find('.play-panel__menu').exists()).toBe(false)

    await toggle.trigger('click')
    expect(wrapper.find('.play-panel__menu').exists()).toBe(true)

    document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(wrapper.find('.play-panel__menu').exists()).toBe(false)
  })
})

describe('PlayPanel: редактирование и копирование из библиотеки', () => {
  it('владельцу на /play/:token показывается ссылка «Редактировать»', async () => {
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    vi.spyOn(quizApi, 'list').mockResolvedValue({
      quizzes: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          type: 'flippairs',
          title: 'Столицы',
          shareToken: TOKEN,
          joinCode: '4821',
          folderId: null,
          questionCount: 4,
          gradingScale: null,
          introTheme: 'nataskium-night',
          thumbnail: { type: 'flippairs', cards: [], pairCount: 4 },
        },
      ],
    })
    const wrapper = await mountPanel()

    const editLink = wrapper.find('.play-panel__actions a')
    expect(editLink.exists()).toBe(true)
    expect(editLink.text()).toBe('Редактировать')
    expect(editLink.attributes('href')).toBe('/teacher/flip-pairs/11111111-1111-4111-8111-111111111111')
  })

  it('авторизованный учитель в библиотеке: своё задание по publicNumber показывает «Редактировать» и код в меню', async () => {
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    vi.spyOn(quizApi, 'list').mockResolvedValueOnce({
      quizzes: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          type: 'missingletters',
          title: 'Столицы',
          questionCount: 4,
          gradingScale: null,
          shareToken: TOKEN,
          joinCode: '5678',
          publicNumber: 12,
          introTheme: 'nataskium-night',
          folderId: null,
          thumbnail: null,
        },
      ],
    })
    const wrapper = await mountLibraryPanel('/library/quiz/12-столицы')

    const editLink = wrapper.find('.play-panel__actions a')
    expect(editLink.exists()).toBe(true)
    expect(editLink.text()).toBe('Редактировать')
    expect(editLink.attributes('href')).toBe('/teacher/missing-letters/22222222-2222-4222-8222-222222222222')

    await gear(wrapper).trigger('click')
    const menuTexts = wrapper.get('#play-panel-settings').findAll('button').map((item) => item.text())
    expect(menuTexts[0]).toContain('Скопировать код')
    expect(menuTexts[0]).toContain('5678')
  })

  it('авторизованный учитель в библиотеке: чужое задание показывает «Скопировать и редактировать» и обрабатывает 409 и 401', async () => {
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    vi.spyOn(quizApi, 'list').mockResolvedValueOnce({ quizzes: [] })
    const takeSpy = vi.spyOn(libraryApi, 'take').mockRejectedValueOnce(new ApiError(409))
    const wrapper = await mountLibraryPanel('/library/quiz/12-столицы')

    const copyButton = wrapper.findAll('.play-panel__actions button')[0]!
    expect(copyButton.text()).toBe('Скопировать и редактировать')

    await copyButton.trigger('click')
    await flushPromises()
    expect(takeSpy).toHaveBeenCalledWith(12, 'access-1')
    expect(wrapper.get('.play-panel__status').text()).toContain('100')

    takeSpy.mockRejectedValueOnce(new ApiError(401))
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 401 }))
    await copyButton.trigger('click')
    await flushPromises()
    expect((wrapper.findAll('dialog')[1]!.element as HTMLDialogElement).open).toBe(true)
  })
})

describe('PlayPanel: смена шаблона', () => {
  it('при пустом compatibleTemplates блок переключения отсутствует в DOM', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.play-panel__templates').exists()).toBe(false)
  })

  it('показывает оригинал и совместимые шаблоны, выбор другого эмитит switchTemplate', async () => {
    const wrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: { kind: 'library', number: 12 },
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'quiz',
        compatibleTemplates: ['matching', 'shortanswer'],
      },
      attachTo: document.body,
      route: '/library/quiz/12-столицы',
    })
    mounted.push(wrapper)
    await flushPromises()

    const radios = wrapper.findAll<HTMLInputElement>('.play-panel__template-input')
    expect(radios.map((r) => r.element.value)).toEqual(['quiz', 'matching', 'shortanswer'])
    expect(radios[0]!.element.checked).toBe(true)
    expect(wrapper.findAll('.play-panel__original-badge')).toHaveLength(1)

    await radios[1]!.setValue(true)
    expect(wrapper.emitted('switchTemplate')?.[0]).toEqual(['matching'])
    // Если родитель не обновил activeTemplate (например, при ошибке), radio не залипает
    expect(radios[1]!.element.checked).toBe(false)
    expect(radios[0]!.element.checked).toBe(true)
  })

  it('после смены формата фокус возвращается на выбранный формат, а не теряется', async () => {
    const wrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: SOURCE,
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'quiz',
        compatibleTemplates: ['matching'],
      },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()

    const chosen = wrapper.get<HTMLInputElement>('.play-panel__template-input[value="matching"]')
    chosen.element.focus()
    await wrapper.setProps({ isSwitchingTemplate: true })
    // Браузер снимает фокус с отключённого поля, happy-dom — нет: фокус сбрасывается через временную кнопку
    const temporary = document.body.appendChild(document.createElement('button'))
    temporary.focus()
    temporary.blur()
    temporary.remove()
    expect(document.activeElement).toBe(document.body)
    await wrapper.setProps({ isSwitchingTemplate: false, activeTemplate: 'matching' })
    await flushPromises()
    expect(document.activeElement).toBe(chosen.element)
  })

  it('смена формата не отбирает фокус, если его успели перенести в другое место', async () => {
    const wrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: SOURCE,
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'quiz',
        compatibleTemplates: ['matching'],
      },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()

    wrapper.get<HTMLInputElement>('.play-panel__template-input[value="matching"]').element.focus()
    await wrapper.setProps({ isSwitchingTemplate: true })
    ;(gear(wrapper).element as HTMLButtonElement).focus()
    await wrapper.setProps({ isSwitchingTemplate: false, activeTemplate: 'matching' })
    await flushPromises()
    expect(document.activeElement).toBe(gear(wrapper).element)
  })

  it('при переключённом шаблоне: плашка, возврат к оригиналу, «Сохранить как копию» и каноническая ссылка без ?template=', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard)

    const wrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: SOURCE,
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'shortanswer',
        compatibleTemplates: ['matching', 'shortanswer'],
      },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()

    expect(wrapper.find('.play-panel__switched-bar').exists()).toBe(true)
    expect(wrapper.get('.play-panel__actions').text()).toContain('Сохранить как копию')
    expect(wrapper.get('.play-panel__actions').text()).not.toContain('Создать задание')

    await wrapper.get('.play-panel__back-original').trigger('click')
    expect(wrapper.emitted('switchTemplate')?.[0]).toEqual(['quiz'])

    await wrapper.findAll('.play-panel__actions button').at(-1)!.trigger('click')
    await flushPromises()
    await wrapper.get('.share-dialog__action').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/play/${TOKEN}`)
  })

  it('«Сохранить как копию»: гость → вход; владелец → quizApi.convert; не-владелец в библиотеке → libraryApi.take + ошибки 409/503', async () => {
    // 1. Гость → диалог входа
    const guestWrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: { kind: 'library', number: 12 },
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'matching',
        compatibleTemplates: ['matching'],
      },
      attachTo: document.body,
      route: '/library/quiz/12-столицы',
    })
    mounted.push(guestWrapper)
    await flushPromises()

    await guestWrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect((guestWrapper.findAll('dialog')[1]!.element as HTMLDialogElement).open).toBe(true)

    // 2. Владелец → quizApi.convert
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    vi.spyOn(quizApi, 'list').mockResolvedValueOnce({
      quizzes: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          type: 'quiz',
          title: 'Столицы',
          shareToken: TOKEN,
          joinCode: '4821',
          folderId: null,
          questionCount: 4,
          gradingScale: null,
          introTheme: 'nataskium-night',
          thumbnail: null,
        },
      ],
    })
    const convertSpy = vi
      .spyOn(quizApi, 'convert')
      .mockResolvedValueOnce({ quizId: '99999999-9999-4999-8999-999999999999', type: 'matching' })

    const ownerWrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: SOURCE,
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'matching',
        compatibleTemplates: ['matching'],
      },
      attachTo: document.body,
    })
    mounted.push(ownerWrapper)
    await flushPromises()

    await ownerWrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect(convertSpy).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', 'matching', 'access-1')
    expect(navigateToMock).toHaveBeenCalledWith('/teacher/matching/99999999-9999-4999-8999-999999999999')

    // 3. Не-владелец в библиотеке → libraryApi.take(number, token, targetType) + обработка 409 и 503
    vi.spyOn(quizApi, 'list').mockResolvedValueOnce({ quizzes: [] })
    const takeSpy = vi
      .spyOn(libraryApi, 'take')
      .mockRejectedValueOnce(new ApiError(409))
      .mockRejectedValueOnce(new ApiError(503))
      .mockResolvedValueOnce({ quizId: '88888888-8888-4888-8888-888888888888', type: 'shortanswer' })

    const libWrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: { kind: 'library', number: 12 },
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'shortanswer',
        compatibleTemplates: ['shortanswer'],
      },
      attachTo: document.body,
      route: '/library/quiz/12-столицы',
    })
    mounted.push(libWrapper)
    await flushPromises()

    await libWrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect(takeSpy).toHaveBeenCalledWith(12, 'access-1', 'shortanswer')
    expect(libWrapper.get('.play-panel__status').text()).toContain('100')

    await libWrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect(libWrapper.get('.play-panel__status').text().length).toBeGreaterThan(0)

    await libWrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()
    expect(navigateToMock).toHaveBeenCalledWith('/teacher/short-answer/88888888-8888-4888-8888-888888888888')
  })

  it('копия из библиотеки: 429 — просьба подождать, а не общая ошибка', async () => {
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    vi.spyOn(quizApi, 'list').mockResolvedValueOnce({ quizzes: [] })
    vi.spyOn(libraryApi, 'take').mockRejectedValueOnce(new ApiError(429))
    const wrapper = await mountSuspended(PlayPanel, {
      props: {
        title: 'Столицы',
        source: { kind: 'library', number: 12 },
        introTheme: 'nataskium-night',
        originalType: 'quiz',
        activeTemplate: 'shortanswer',
        compatibleTemplates: ['shortanswer'],
      },
      route: '/library/quiz/12-столицы',
    })
    mounted.push(wrapper)
    await flushPromises()

    await wrapper.get('.play-panel__button--create').trigger('click')
    await flushPromises()

    expect(wrapper.get('.play-panel__status').text()).toContain('Слишком много попыток')
  })
})

describe('PlayPanel: образцы стилей', () => {
  it('картинки появляются, только когда до стилей докрутили: на медленной сети они не мешают обложке', async () => {
    isStylesNear = false
    const wrapper = await mountPanel()
    expect(wrapper.findAll('.play-panel__style').length).toBeGreaterThan(0)
    expect(wrapper.findAll('.intro-theme-preview__image')).toHaveLength(0)
    showStyles()
    await flushPromises()
    expect(wrapper.findAll('.intro-theme-preview__image')).toHaveLength(wrapper.findAll('.play-panel__style').length)
  })
})
