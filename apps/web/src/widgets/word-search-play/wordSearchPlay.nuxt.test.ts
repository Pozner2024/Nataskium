import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type PlayWordSearchResponse, wordSearchPlayApi } from '@/entities/word-search'
import { ApiError } from '@/shared'
import WordSearchBoard from './components/WordSearchBoard.vue'
import { useWordSearchPlayStore } from './store'

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const GAME: PlayWordSearchResponse = {
  type: 'wordsearch',
  title: 'Спорт',
  showAnswers: false,
  version: 'v1',
  timer: { mode: 'limit', seconds: 60 },
  introTheme: 'nataskium-night',
  width: 6,
  height: 6,
  allowDiagonals: false,
  grid: Array.from({ length: 6 }, () => ['Б', 'О', 'К', 'С', 'А', 'Р']),
  wordCount: 3,
}

beforeEach(() => {
  vi.restoreAllMocks()
  useWordSearchPlayStore().dispose()
})

describe('поле «Поиска слов»: отправка не удалась', () => {
  it('время вышло: сообщает об этом и предлагает повторить отправку', async () => {
    const finish = vi.spyOn(wordSearchPlayApi, 'finish').mockRejectedValue(new Error('network'))
    const store = useWordSearchPlayStore()
    await store.load(SOURCE, GAME)
    const wrapper = await mountSuspended(WordSearchBoard)

    store.expire()
    await flushPromises()

    expect(wrapper.text()).toContain('Время вышло')
    expect(wrapper.find('[role="alert"]').text()).toBe('Не получилось, попробуйте ещё раз')
    expect(wrapper.find('.ws-board__finish').text()).toBe('Повторить')

    await wrapper.find('.ws-board__finish').trigger('click')
    expect(finish).toHaveBeenCalledTimes(2)
  })

  it('учитель изменил задание: остаётся только «Начать заново»', async () => {
    vi.spyOn(wordSearchPlayApi, 'finish').mockRejectedValue(new ApiError(409))
    const store = useWordSearchPlayStore()
    await store.load(SOURCE, GAME)
    const wrapper = await mountSuspended(WordSearchBoard)

    store.expire()
    await flushPromises()

    expect(wrapper.find('.ws-board__reload').text()).toBe('Начать заново')
    expect(wrapper.find('.ws-board__finish').exists()).toBe(false)
  })

  it('время ещё идёт: кнопка остаётся «Завершить», о времени не сообщается', async () => {
    vi.spyOn(wordSearchPlayApi, 'finish').mockRejectedValue(new Error('network'))
    const store = useWordSearchPlayStore()
    await store.load(SOURCE, GAME)
    const wrapper = await mountSuspended(WordSearchBoard)

    await store.finish()
    await flushPromises()

    expect(wrapper.text()).not.toContain('Время вышло')
    expect(wrapper.find('.ws-board__finish').text()).toBe('Завершить')
  })
})
