import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearNuxtState, useRouter } from '#imports'
import { type LibraryListItem, type LibraryListResponse, libraryApi } from '@/entities/library'
import { LIBRARY_VIEW_STORAGE_KEY } from './useLibraryView'
import { ApiError } from '@/shared'
import LibraryBrowser from './LibraryBrowser.vue'

const CREATED_AT = '2026-11-15T10:00:00.000Z'
const NEXT_CURSOR = 'v1~2026-11-15T10:00:00.000000Z~12'
const LAST_CURSOR = 'v1~2026-11-15T09:00:00.000000Z~7'
const SEARCH_CURSOR = 'v1~2026-11-15T11:00:00.000000Z~9'

const GROUPS = {
  groups: [{ slug: 'geography', names: { ru: 'География', en: 'Geography', de: 'Geografie', fr: 'Géographie' } }],
}

function summary(number: number, title: string, overrides: Partial<LibraryListItem> = {}): LibraryListItem {
  return {
    number,
    type: 'quiz' as const,
    title,
    groupSlug: 'geography',
    questionCount: 3,
    graded: false,
    createdAt: CREATED_AT,
    introTheme: 'nataskium-night',
    thumbnail: null,
    ...overrides,
  }
}

function listBody(quizzes: LibraryListItem[], nextCursor: string | null = null): LibraryListResponse {
  return { quizzes, page: 1, hasNext: nextCursor !== null, nextCursor }
}

let wrapper: VueWrapper

async function mountBrowser(route?: string) {
  wrapper = await mountSuspended(LibraryBrowser, { props: { group: 'geography' }, route })
  await flushPromises()
}

function titleLinks() {
  return wrapper.findAll('.library-browser__title a')
}

beforeEach(() => {
  clearNuxtState('library-groups')
  vi.spyOn(libraryApi, 'groups').mockResolvedValue(GROUPS)
})

afterEach(async () => {
  wrapper.unmount()
  vi.restoreAllMocks()
  await useRouter().push('/')
})

describe('LibraryBrowser по типу', () => {
  it('без поиска и строки типа; «Показать ещё» передаёт курсор с тем же типом', async () => {
    vi.spyOn(libraryApi, 'list')
      .mockResolvedValueOnce(listBody([summary(1, 'Пары', { type: 'matching' })], NEXT_CURSOR))
      .mockResolvedValueOnce(listBody([summary(2, 'Ещё пары', { type: 'matching' })]))
    wrapper = await mountSuspended(LibraryBrowser, { props: { type: 'matching' } })
    await flushPromises()

    expect(libraryApi.list).toHaveBeenNthCalledWith(1, { group: null, q: null, page: 1, type: 'matching' })
    expect(wrapper.find('form[role="search"]').exists()).toBe(false)
    expect(wrapper.find('.library-browser__type').exists()).toBe(false)

    await wrapper.get('.library-browser__button').trigger('click')
    await flushPromises()

    expect(libraryApi.list).toHaveBeenNthCalledWith(2, { group: null, q: null, cursor: NEXT_CURSOR, type: 'matching' })
  })

  it('пусто — текст про готовые задания этой игры', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([]))
    wrapper = await mountSuspended(LibraryBrowser, { props: { type: 'quiz' } })
    await flushPromises()

    expect(wrapper.get('.library-browser__empty').text()).toBe('Готовых заданий в этой игре пока нет.')
  })
})

describe('LibraryBrowser', () => {
  it('заголовок плитки — ссылка /library/quiz/<номер>-<slug>', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(12, 'World Capitals!'), summary(7, 'Fractions 2')]))
    await mountBrowser()

    expect(libraryApi.list).toHaveBeenCalledWith({ group: 'geography', q: null, page: 1 })
    expect(titleLinks().map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['World Capitals!', '/library/quiz/12-world-capitals'],
      ['Fractions 2', '/library/quiz/7-fractions-2'],
    ])
  })

  it('на английском ссылка с префиксом /en', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(12, 'World Capitals')]))
    await mountBrowser('/en/library/geography')

    expect(titleLinks().map((link) => link.attributes('href'))).toEqual(['/en/library/quiz/12-world-capitals'])
  })

  it('кириллический заголовок даёт кириллический slug', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(5, 'Столицы Европы')]))
    await mountBrowser()

    const href = titleLinks()[0]!.attributes('href')!
    expect(decodeURIComponent(href)).toBe('/library/quiz/5-столицы-европы')
  })

  it('кириллический заголовок на английском сайте: префикс и кириллический slug', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(5, 'Столицы Европы')]))
    await mountBrowser('/en/library/geography')

    expect(decodeURIComponent(titleLinks()[0]!.attributes('href')!)).toBe('/en/library/quiz/5-столицы-европы')
  })

  it('заголовок без букв и цифр даёт запасной slug, но номер остаётся', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(9, '!!!')]))
    await mountBrowser()

    expect(titleLinks()[0]!.attributes('href')).toBe('/library/quiz/9-quiz')
  })

  it('в плитке — группа, число вопросов и оценивание', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(1, 'Столицы', { graded: true })]))
    await mountBrowser()

    expect(wrapper.find('.library-browser__meta').text()).toBe('География · Вопросов: 3')
    expect(wrapper.find('.library-browser__grade').text()).toBe('С оценкой')
  })

  it('в плитке — название типа; у сопоставления «Пары: N», у заполнения пропусков «Пропусков: N»', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(
      listBody([
        summary(1, 'Столицы'),
        summary(2, 'Животные', { type: 'matching', questionCount: 8 }),
        summary(3, 'Реки', {
          type: 'fillblanks',
          questionCount: 4,
          thumbnail: { type: 'fillblanks', segments: ['Главная река — ', '.'], blankCount: 4 },
        }),
      ]),
    )
    await mountBrowser()

    const cards = wrapper.findAll('.library-browser__card')
    expect(cards.map((card) => card.find('.library-browser__type').text())).toEqual(['Викторина', 'Сопоставление', 'Заполнение пропусков'])
    expect(cards.map((card) => card.find('.library-browser__meta').text())).toEqual([
      'География · Вопросов: 3',
      'География · Пары: 8',
      'География · Пропусков: 4',
    ])
    expect(cards[2]!.findAll('.activity-thumbnail__blank')).toHaveLength(1)
  })

  it('пустой раздел — сообщение, без списка', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([]))
    await mountBrowser()

    expect(wrapper.find('.library-browser__list').exists()).toBe(false)
    expect(wrapper.find('.library-browser__empty').text()).toBe('В этом разделе пока нет заданий')
  })

  it('ошибка — сообщение с role="alert", «Повторить» грузит заново', async () => {
    const list = vi.spyOn(libraryApi, 'list').mockRejectedValueOnce(new ApiError(500))
    await mountBrowser()

    expect(wrapper.find('.library-browser__error [role="alert"]').text()).toBe('Не получилось загрузить задания')
    list.mockResolvedValue(listBody([summary(12, 'Столицы')]))
    await wrapper.find('.library-browser__error button').trigger('click')
    await flushPromises()

    expect(list).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.library-browser__error').exists()).toBe(false)
    expect(titleLinks()).toHaveLength(1)
  })

  it('«Показать ещё» дописывает карточки без дублей и использует каждый новый курсор до null', async () => {
    const list = vi
      .spyOn(libraryApi, 'list')
      .mockResolvedValueOnce({ ...listBody([summary(12, 'Столицы')], NEXT_CURSOR), hasNext: false })
      .mockResolvedValueOnce(listBody([summary(12, 'Столицы'), summary(7, 'Реки'), summary(7, 'Дубль')], LAST_CURSOR))
      .mockResolvedValueOnce(listBody([summary(8, 'Горы')]))
    await mountBrowser()

    await wrapper.get('.library-browser__button').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith({ group: 'geography', q: null, cursor: NEXT_CURSOR })

    await wrapper.get('.library-browser__button').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith({ group: 'geography', q: null, cursor: LAST_CURSOR })

    expect(titleLinks().map((link) => decodeURIComponent(link.attributes('href')!))).toEqual([
      '/library/quiz/12-столицы',
      '/library/quiz/7-реки',
      '/library/quiz/8-горы',
    ])
    expect(wrapper.find('.library-browser__button').exists()).toBe(false)
    expect(list).toHaveBeenCalledTimes(3)
  })

  it('без следующей страницы кнопки «Показать ещё» нет', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(12, 'Столицы')]))
    await mountBrowser()

    expect(wrapper.text()).not.toContain('Показать ещё')
  })

  it('без курсора не переходит на offset, даже если старый сервер вернул hasNext', async () => {
    const list = vi.spyOn(libraryApi, 'list').mockResolvedValue({ quizzes: [summary(12, 'Столицы')], page: 1, hasNext: true })
    await mountBrowser()

    expect(titleLinks()).toHaveLength(1)
    expect(wrapper.find('.library-browser__button').exists()).toBe(false)
    expect(list).toHaveBeenCalledOnce()
  })

  it('ошибка «Показать ещё» оставляет плитки, повтор отправляет тот же курсор с тем же поиском', async () => {
    const list = vi.spyOn(libraryApi, 'list')
      .mockResolvedValueOnce(listBody([summary(12, 'Столицы')]))
      .mockResolvedValueOnce(listBody([summary(9, 'Днепр')], SEARCH_CURSOR))
      .mockRejectedValueOnce(new ApiError(429))
      .mockResolvedValueOnce(listBody([summary(10, 'Волга')]))
    await mountBrowser()
    await wrapper.get('input[type="search"]').setValue('  Реки  ')
    await wrapper.get('form[role="search"]').trigger('submit')
    await flushPromises()

    await wrapper.get('.library-browser__button').trigger('click')
    await flushPromises()

    expect(titleLinks().map((link) => link.text())).toEqual(['Днепр'])
    expect(wrapper.find('.library-browser__hint[role="alert"]').text()).toBe('Не получилось загрузить задания')

    await wrapper.get('.library-browser__button').trigger('click')
    await flushPromises()

    expect(list).toHaveBeenNthCalledWith(2, { group: 'geography', q: 'Реки', page: 1 })
    expect(list).toHaveBeenNthCalledWith(3, { group: 'geography', q: 'Реки', cursor: SEARCH_CURSOR })
    expect(list).toHaveBeenNthCalledWith(4, { group: 'geography', q: 'Реки', cursor: SEARCH_CURSOR })
    expect(titleLinks().map((link) => link.text())).toEqual(['Днепр', 'Волга'])
    expect(wrapper.find('.library-browser__hint[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('.library-browser__button').exists()).toBe(false)
  })

  it('HTML в названии выводится текстом', async () => {
    const payload = '<b>жир</b>'
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(3, payload)]))
    await mountBrowser()

    expect(titleLinks()[0]!.text()).toBe(payload)
    expect(wrapper.find('.library-browser__title b').exists()).toBe(false)
  })

  it('пока группы не загружены, в мета-строке карточки нет ведущей точки', async () => {
    vi.spyOn(libraryApi, 'groups').mockReturnValue(new Promise(() => {}))
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(1, 'Столицы')]))
    await mountBrowser()

    const meta = wrapper.get('.library-browser__meta').text()
    expect(meta.startsWith('·')).toBe(false)
    expect(meta).not.toContain('·')
  })

  it('новый поиск сбрасывает курсор и игнорирует поздний ответ старой подгрузки', async () => {
    let resolveMore!: (value: ReturnType<typeof listBody>) => void
    const list = vi.spyOn(libraryApi, 'list')
      .mockResolvedValueOnce(listBody([summary(1, 'Первая')], NEXT_CURSOR))
      .mockReturnValueOnce(new Promise((resolve) => { resolveMore = resolve }))
      .mockResolvedValueOnce(listBody([summary(1, 'Поиск')], SEARCH_CURSOR))
      .mockResolvedValueOnce(listBody([summary(3, 'Свежая')]))

    await mountBrowser()
    await wrapper.get('.library-browser__button').trigger('click')
    expect(wrapper.get('.library-browser__button').attributes('disabled')).toBeDefined()

    await wrapper.get('input[type="search"]').setValue('Поиск')
    await wrapper.get('form[role="search"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('.library-browser__button').attributes('disabled')).toBeUndefined()
    expect(titleLinks().map((link) => link.text())).toEqual(['Поиск'])

    resolveMore(listBody([summary(2, 'Устаревшая')], LAST_CURSOR))
    await flushPromises()

    expect(titleLinks().map((link) => link.text())).toEqual(['Поиск'])
    await wrapper.get('.library-browser__button').trigger('click')
    await flushPromises()

    expect(list).toHaveBeenNthCalledWith(2, { group: 'geography', q: null, cursor: NEXT_CURSOR })
    expect(list).toHaveBeenNthCalledWith(3, { group: 'geography', q: 'Поиск', page: 1 })
    expect(list).toHaveBeenNthCalledWith(4, { group: 'geography', q: 'Поиск', cursor: SEARCH_CURSOR })
    expect(titleLinks().map((link) => link.text())).toEqual(['Поиск', 'Свежая'])
  })

  it('у каждой карточки — миниатюра в стиле задания', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(
      listBody([
        summary(1, 'Ночь', { thumbnail: { type: 'truefalse', statement: 'Земля круглая' } }),
        summary(2, 'День', { introTheme: 'nataskium-day' }),
      ]),
    )
    await mountBrowser()

    const previews = wrapper.findAll('.library-browser__card .intro-theme-preview')
    expect(previews).toHaveLength(2)
    expect(previews[0]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[0]!.text()).toContain('Земля круглая')
    expect(previews[1]!.classes()).toContain('intro-theme-preview--light')
  })

  it('по умолчанию — плиткой; «Списком» переключает вид', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(1, 'Задание')]))
    await mountBrowser()

    const tiles = wrapper.get('button[data-view="tiles"]')
    const list = wrapper.get('button[data-view="list"]')
    expect(wrapper.get('.library-browser__list').classes()).toContain('library-browser__list--tiles')
    expect(tiles.attributes('aria-pressed')).toBe('true')
    expect(list.attributes('aria-pressed')).toBe('false')

    await list.trigger('click')

    expect(wrapper.get('.library-browser__list').classes()).toContain('library-browser__list--list')
    expect(tiles.attributes('aria-pressed')).toBe('false')
    expect(list.attributes('aria-pressed')).toBe('true')
    expect(list.text()).toContain('Списком')
  })
})

describe('LibraryBrowser: вид и миниатюры', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  function listClasses() {
    return wrapper.get('.library-browser__list').classes()
  }

  it('выбор «Списком» сохраняется и применяется после повторного монтирования', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(1, 'Задание')]))
    await mountBrowser()
    await wrapper.get('button[data-view="list"]').trigger('click')
    wrapper.unmount()

    await mountBrowser()

    expect(listClasses()).toContain('library-browser__list--list')
    expect(wrapper.get('button[data-view="list"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('button[data-view="tiles"]').attributes('aria-pressed')).toBe('false')
  })

  it('возврат к «Плиткой» тоже сохраняется', async () => {
    localStorage.setItem(LIBRARY_VIEW_STORAGE_KEY, 'list')
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(1, 'Задание')]))
    await mountBrowser()
    expect(listClasses()).toContain('library-browser__list--list')

    await wrapper.get('button[data-view="tiles"]').trigger('click')
    wrapper.unmount()
    await mountBrowser()

    expect(listClasses()).toContain('library-browser__list--tiles')
    expect(wrapper.get('button[data-view="tiles"]').attributes('aria-pressed')).toBe('true')
  })

  it('переключатель — группа с переведённой подписью из обычных кнопок, доступных с клавиатуры', async () => {
    vi.spyOn(libraryApi, 'list').mockResolvedValue(listBody([summary(1, 'Задание')]))
    wrapper = await mountSuspended(LibraryBrowser, { props: { group: 'geography' }, attachTo: document.body })
    await flushPromises()

    const group = wrapper.get('[role="group"]')
    expect(group.attributes('aria-label')).toBeTruthy()
    expect(group.attributes('aria-label')).not.toContain('library.view')
    const buttons = group.findAll('button')
    expect(buttons.map((button) => button.attributes('data-view'))).toEqual(['tiles', 'list'])
    for (const button of buttons) {
      expect(button.attributes('type')).toBe('button')
      expect(button.attributes('tabindex')).toBeUndefined()
      expect(button.text()).not.toContain('library.view')
    }

    const list = buttons[1]!.element as HTMLButtonElement
    list.focus()
    expect(document.activeElement).toBe(list)
  })

  it('у догруженных «Показать ещё» карточек тоже миниатюры, вид не сбрасывается', async () => {
    vi.spyOn(libraryApi, 'list')
      .mockResolvedValueOnce(listBody([summary(12, 'Столицы', { thumbnail: { type: 'truefalse', statement: 'Первая страница' } })], NEXT_CURSOR))
      .mockResolvedValueOnce(
        listBody(
          [
            summary(7, 'Реки', { introTheme: 'nataskium-day', thumbnail: { type: 'matching', definitions: ['течёт', 'впадает'] } }),
            summary(8, 'Горы', { thumbnail: null }),
          ],
        ),
      )
    await mountBrowser()
    await wrapper.get('button[data-view="list"]').trigger('click')

    await wrapper.findAll('button').find((button) => button.text() === 'Показать ещё')!.trigger('click')
    await flushPromises()

    const cards = wrapper.findAll('.library-browser__card')
    expect(cards).toHaveLength(3)
    expect(cards.every((card) => card.find('.intro-theme-preview').exists())).toBe(true)
    expect(cards[0]!.text()).toContain('Первая страница')
    expect(cards[1]!.findAll('.activity-thumbnail__definition').map((row) => row.text())).toEqual(['течёт', 'впадает'])
    expect(cards[1]!.get('.intro-theme-preview').classes()).toContain('intro-theme-preview--light')
    expect(cards[2]!.find('.intro-theme-preview__question').exists()).toBe(true)
    expect(listClasses()).toContain('library-browser__list--list')
  })
})
