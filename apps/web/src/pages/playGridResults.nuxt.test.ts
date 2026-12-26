import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crosswordPlayApi } from '@/entities/crossword'
import { playApi } from '@/entities/quiz'
import { wordSearchPlayApi } from '@/entities/word-search'
import { ApiError } from '@/shared'
import { CrosswordPlay } from '@/widgets/crossword-play'
import { WordSearchPlay } from '@/widgets/word-search-play'

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const LIMIT_SECONDS = 60
// Предупреждение звучит на последней четверти лимита
const LOW_TIME_SECONDS = 15
const MS = 1000
const META = {
  title: 'Спорт',
  showAnswers: false,
  version: 'v1',
  introTheme: 'nataskium-night',
  timer: { mode: 'limit', seconds: LIMIT_SECONDS },
}
const RESULT = { percent: 40, grade: null, correctCount: 2, partialCount: 0, totalCount: 5 }

const GAMES = [
  {
    name: 'кроссворд',
    component: CrosswordPlay,
    api: crosswordPlayApi,
    finish: '.crossword-board__finish',
    initial: {
      type: 'crossword',
      ...META,
      width: 3,
      height: 1,
      words: [{ number: 1, direction: 'across', row: 0, col: 0, length: 3, clue: 'Питомец' }],
    },
  },
  {
    name: 'поиск слов',
    component: WordSearchPlay,
    api: wordSearchPlayApi,
    finish: '.ws-board__finish',
    initial: {
      type: 'wordsearch',
      ...META,
      width: 3,
      height: 3,
      allowDiagonals: false,
      grid: [['К', 'О', 'Т'], ['А', 'Б', 'В'], ['Г', 'Д', 'Е']],
      wordCount: 1,
    },
  },
]

let wrapper: VueWrapper | undefined

async function mountGame(game: (typeof GAMES)[number], initial: unknown): Promise<VueWrapper> {
  wrapper = await mountSuspended(game.component, { props: { source: SOURCE, initial } as never, attachTo: document.body })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe.each(GAMES)('$name', (game) => {
  it('итог как в остальных играх: название, процент, «верно из», скрытые ответы и фокус на заголовке', async () => {
    vi.spyOn(game.api, 'finish').mockResolvedValue({ result: RESULT } as never)
    const page = await mountGame(game, game.initial)
    await page.get(game.finish).trigger('click')
    await flushPromises()

    const heading = page.get('h1')
    expect(heading.text()).toBe('Задание «Спорт» завершено')
    expect(document.activeElement).toBe(heading.element)
    expect(page.text()).toContain('40%')
    expect(page.text()).toContain('Верно: 2 из 5')
    expect(page.text()).toContain('В этом задании правильные слова не показываются.')
    expect(page.text()).toContain('Пройти ещё раз')
  })

  it('скринридеру сообщается, что время заканчивается', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const page = await mountGame(game, game.initial)
    await vi.advanceTimersByTimeAsync((LIMIT_SECONDS - LOW_TIME_SECONDS) * MS)
    await flushPromises()
    expect(page.findAll('[role="status"]').some((status) => status.text().includes('0:15'))).toBe(true)
  })

  it('задание не найдено — сообщение объявляется', async () => {
    vi.spyOn(playApi, 'get').mockRejectedValue(new ApiError(404))
    const page = await mountGame(game, undefined)
    expect(page.get('[role="alert"]').text()).toBe('Задание не найдено')
  })
})
