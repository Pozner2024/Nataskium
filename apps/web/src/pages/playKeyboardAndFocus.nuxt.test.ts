import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Component } from 'vue'
import { AnagramPlay } from '@/widgets/anagram-play'
import { CrosswordPlay } from '@/widgets/crossword-play'
import { FillBlanksPlay } from '@/widgets/fill-blanks-play'
import { FlipPairsPlay } from '@/widgets/flip-pairs-play'
import { GroupSortPlay } from '@/widgets/group-sort-play'
import { MatchingPlay } from '@/widgets/matching-play'
import { MissingLettersPlay } from '@/widgets/missing-letters-play'
import { PuzzlePlay } from '@/widgets/puzzle-play'
import { RankOrderPlay } from '@/widgets/rank-order-play'
import { WordSearchPlay } from '@/widgets/word-search-play'

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const META = {
  title: 'Задание',
  showAnswers: false,
  version: 'v1',
  introTheme: 'nataskium-night' as const,
  timer: { mode: 'none' as const },
}
const card = (text: string) => ({ text, imageUrl: null })

const INITIAL = {
  matching: { type: 'matching', matching: { ...META, definitions: ['мяукает', 'лает'], terms: ['пёс', 'кот'] } },
  fillBlanks: { type: 'fillblanks', ...META, segments: ['Кот ', ', пёс ', '.'], words: ['лает', 'мяукает'] },
  groupSort: { type: 'groupsort', ...META, groups: ['Фрукты', 'Овощи'], items: ['Яблоко', 'Морковь'] },
  anagram: { type: 'anagram', ...META, shuffleQuestions: false, items: [{ letters: ['Т', 'К', 'О'], hint: null, targetLetters: null }] },
  crossword: {
    type: 'crossword',
    ...META,
    width: 3,
    height: 1,
    words: [{ number: 1, direction: 'across', row: 0, col: 0, length: 3, clue: 'Питомец' }],
  },
  wordSearch: {
    type: 'wordsearch',
    ...META,
    width: 3,
    height: 3,
    allowDiagonals: false,
    grid: [['К', 'О', 'Т'], ['А', 'Б', 'В'], ['Г', 'Д', 'Е']],
    wordCount: 1,
  },
  rankOrder: {
    type: 'rankorder',
    ...META,
    isGraded: false,
    prompt: '',
    startLabel: '',
    endLabel: '',
    items: [card('Земля'), card('Венера')],
  },
  flipPairs: { type: 'flippairs', ...META, cards: [0, 1, 0, 1].map((pairId) => ({ pairId, ...card(`Пара ${pairId}`) })) },
  missingLetters: {
    type: 'missingletters',
    ...META,
    shuffleQuestions: false,
    answerMode: 'choices',
    content: {
      format: 'words',
      items: [{ segments: ['м', 'локо'], hint: '', imageUrl: null, choices: [['а', 'о']] }],
    },
  },
  puzzle: { type: 'puzzle', ...META, imageUrl: 'https://storage.example.test/map.webp', size: 2 },
}

let wrapper: VueWrapper | undefined
let dialog: HTMLDialogElement | undefined

async function mountGame(game: Component, initial: unknown): Promise<VueWrapper> {
  wrapper = await mountSuspended(game, { props: { source: SOURCE, initial }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

// «Как играть» — нативный <dialog>: роли в разметке у него нет
function openRules(): void {
  dialog = document.createElement('dialog')
  dialog.setAttribute('open', '')
  document.body.append(dialog)
}

function press(key: string): void {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  dialog?.remove()
  dialog = undefined
  vi.restoreAllMocks()
})

describe('Клавиши игры не действуют под открытым окном', () => {
  it.each([
    ['сопоставление', MatchingPlay, INITIAL.matching, '.matching-board__pool button'],
    ['заполнение пропусков', FillBlanksPlay, INITIAL.fillBlanks, '.fill-blanks-board__pool button'],
    ['сортировка по группам', GroupSortPlay, INITIAL.groupSort, '.group-sort-board__tray button'],
  ])('%s: Esc закрывает окно, а не снимает выбор', async (_name, game, initial, item) => {
    const page = await mountGame(game, initial)
    await page.get(item).trigger('click')
    expect(page.get(item).attributes('aria-pressed')).toBe('true')
    openRules()
    press('Escape')
    await flushPromises()
    expect(page.get(item).attributes('aria-pressed')).toBe('true')

    dialog?.remove()
    press('Escape')
    await flushPromises()
    expect(page.get(item).attributes('aria-pressed')).toBe('false')
  })

  it('анаграмма: Backspace не стирает букву', async () => {
    const page = await mountGame(AnagramPlay, INITIAL.anagram)
    await page.get('.anagram-board__tile').trigger('click')
    expect(page.findAll('.anagram-board__slot--filled')).toHaveLength(1)
    openRules()
    press('Backspace')
    await flushPromises()
    expect(page.findAll('.anagram-board__slot--filled')).toHaveLength(1)

    dialog?.remove()
    press('Backspace')
    await flushPromises()
    expect(page.findAll('.anagram-board__slot--filled')).toHaveLength(0)
  })
})

function pressOn(element: Element, key: string): void {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

describe('Экранный диктор', () => {
  it.each([
    ['анаграмма', AnagramPlay, INITIAL.anagram],
    ['кроссворд', CrosswordPlay, INITIAL.crossword],
    ['поиск слов', WordSearchPlay, INITIAL.wordSearch],
    ['расставь по порядку', RankOrderPlay, INITIAL.rankOrder],
    ['открой пары', FlipPairsPlay, INITIAL.flipPairs],
    ['сортировка по группам', GroupSortPlay, INITIAL.groupSort],
    ['пропущенные буквы', MissingLettersPlay, INITIAL.missingLetters],
  ])('%s: во время игры есть один заголовок с названием задания', async (_name, game, initial) => {
    const page = await mountGame(game, initial)
    expect(page.findAll('h1').map((heading) => heading.text())).toEqual([META.title])
  })

  it('пропущенные буквы: имя пропуска называет выбранную букву', async () => {
    const page = await mountGame(MissingLettersPlay, INITIAL.missingLetters)
    const slot = page.get('.words-play-stage__slot')
    expect(slot.attributes('aria-label')).toBe('Пропуск 1: пусто')

    await page.findAll('.words-play-stage__choices button').find((button) => button.text() === 'о')!.trigger('click')

    expect(slot.attributes('aria-label')).toBe('Пропуск 1: о')
  })

  it('расставь по порядку: новое место объявляется, фокус на краю списка не теряется', async () => {
    const page = await mountGame(RankOrderPlay, INITIAL.rankOrder)
    const down = page.findAll('.rank-order-board__card')[0]!.findAll('button')[1]!
    down.element.focus()

    await down.trigger('click')
    await flushPromises()

    expect(page.get('[aria-live="polite"]').text()).toBe('«Земля»: место 2 из 2')
    expect(document.activeElement).toBe(page.findAll('.rank-order-board__card')[1]!.findAll('button')[0]!.element)
  })

  it('кроссворд: поле ввода связано с вопросом, клетки названы по месту', async () => {
    const page = await mountGame(CrosswordPlay, INITIAL.crossword)
    const cells = page.findAll('.crossword-board__cell')
    expect(page.get('.crossword-board__grid').attributes('role')).toBe('group')
    expect(cells[0]!.attributes('aria-label')).toBe('1, строка 1, столбец 1')
    expect(cells[1]!.attributes('aria-label')).toBe('строка 1, столбец 2')

    await cells[0]!.trigger('click')

    const clueId = page.get('.crossword-board__hidden-input').attributes('aria-describedby')
    expect(page.get(`[id="${clueId}"]`).text()).toContain('Питомец')
  })

  it('поиск слов: в сетке одна остановка Tab, дальше стрелки', async () => {
    const page = await mountGame(WordSearchPlay, INITIAL.wordSearch)
    const cells = page.findAll('.ws-board__cell')
    expect(cells.filter((cell) => cell.attributes('tabindex') === '0')).toHaveLength(1)

    pressOn(cells[0]!.element, 'ArrowRight')
    await flushPromises()
    pressOn(cells[1]!.element, 'ArrowDown')
    await flushPromises()

    expect(document.activeElement).toBe(cells[4]!.element)
    expect(cells[4]!.attributes('tabindex')).toBe('0')
    expect(cells[0]!.attributes('tabindex')).toBe('-1')
  })

  it('анаграмма: место названо, после выбора буквы фокус на следующей', async () => {
    const page = await mountGame(AnagramPlay, INITIAL.anagram)
    expect(page.findAll('.anagram-board__slot')[0]!.attributes('aria-label')).toBe('Место 1: пусто')
    page.get<HTMLButtonElement>('.anagram-board__tile').element.focus()

    await page.get('.anagram-board__tile').trigger('click')
    await flushPromises()

    expect(page.findAll('.anagram-board__slot')[0]!.attributes('aria-label')).toBe('Место 1: Т')
    expect(document.activeElement).toBe(page.get('.anagram-board__tile').element)
  })

  it('сортировка: карточку кладёт обычная кнопка группы, результат объявляется, фокус на следующей карточке', async () => {
    const page = await mountGame(GroupSortPlay, INITIAL.groupSort)
    expect(page.find('.group-sort-board__place').exists()).toBe(false)
    await page.get('.group-sort-board__pool button').trigger('click')
    expect(page.get('.group-sort-board__group').attributes('role')).toBeUndefined()
    const place = page.findAll('.group-sort-board__place')[1]!
    expect(place.attributes('aria-label')).toBe('Положить «Яблоко» в группу «Овощи»')

    await place.trigger('click')
    await flushPromises()

    expect(page.get('[aria-live="polite"]').text()).toBe('«Яблоко» теперь в группе «Овощи»')
    expect(document.activeElement).toBe(page.get('.group-sort-board__pool button').element)
  })
})

describe('Сортировка по группам: фокус и объявления', () => {
  const chip = (page: VueWrapper, text: string) => page.findAll('.group-sort-board__chip').find((button) => button.text() === text)!
  const announced = (page: VueWrapper) => page.get('.group-sort-board [aria-live="polite"]').text()

  async function placeApple(page: VueWrapper): Promise<void> {
    await chip(page, 'Яблоко').trigger('click')
    await page.findAll('.group-sort-board__place')[0]!.trigger('click')
    await flushPromises()
  }

  it('касание группы не прокручивает игру к карточкам, нажатие с клавиатуры прокручивает', async () => {
    const page = await mountGame(GroupSortPlay, INITIAL.groupSort)
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => undefined)
    await chip(page, 'Яблоко').trigger('click')
    await page.findAll('.group-sort-board__place')[0]!.trigger('click', { detail: 1 })
    await flushPromises()
    expect(document.activeElement).toBe(chip(page, 'Морковь').element)
    expect(scroll).not.toHaveBeenCalled()

    await chip(page, 'Яблоко').trigger('click')
    await page.findAll('.group-sort-board__place')[1]!.trigger('click', { detail: 0 })
    await flushPromises()
    expect(scroll).toHaveBeenCalled()
  })

  it('карточка, положенная через соседнюю, тоже объявляется', async () => {
    const page = await mountGame(GroupSortPlay, INITIAL.groupSort)
    await placeApple(page)
    await chip(page, 'Морковь').trigger('click')
    await chip(page, 'Яблоко').trigger('click')
    await flushPromises()
    expect(announced(page)).toBe('«Морковь» теперь в группе «Фрукты»')
  })

  it('та же группа ещё раз: ложного объявления нет', async () => {
    const page = await mountGame(GroupSortPlay, INITIAL.groupSort)
    await placeApple(page)
    await chip(page, 'Морковь').trigger('click')
    await page.findAll('.group-sort-board__place')[1]!.trigger('click')
    await flushPromises()
    await placeApple(page)
    expect(announced(page)).toBe('«Морковь» теперь в группе «Овощи»')
  })

  it('возврат карточки и отмена по Esc оставляют фокус на этой карточке', async () => {
    const page = await mountGame(GroupSortPlay, INITIAL.groupSort)
    await placeApple(page)
    await chip(page, 'Яблоко').trigger('click')
    page.get<HTMLButtonElement>('.group-sort-board__return-btn').element.focus()
    await page.get('.group-sort-board__return-btn').trigger('click')
    await flushPromises()
    expect(announced(page)).toBe('')
    expect(document.activeElement).toBe(chip(page, 'Яблоко').element)

    await chip(page, 'Морковь').trigger('click')
    page.get<HTMLButtonElement>('.group-sort-board__place').element.focus()
    pressOn(document.activeElement!, 'Escape')
    await flushPromises()
    expect(document.activeElement).toBe(chip(page, 'Морковь').element)
  })
})

describe('Пропущенные буквы: фокус не теряется после выбора буквы', () => {
  const twoGaps = { segments: ['к', 'р', 'ва'], choices: [['о', 'а'], ['о', 'у']] }

  it('слова: фокус на следующем пропуске, после касания игра не прокручивается', async () => {
    const words = { format: 'words', items: [{ ...twoGaps, hint: '', imageUrl: null }] }
    const page = await mountGame(MissingLettersPlay, { ...INITIAL.missingLetters, content: words })
    const slot = () => page.findAll('.words-play-stage__slot')[1]!.element
    const scroll = vi.fn()
    slot().scrollIntoView = scroll
    await page.get('.words-play-stage__choice').trigger('click', { detail: 1 })
    await flushPromises()
    expect(document.activeElement).toBe(slot())
    expect(scroll).not.toHaveBeenCalled()
  })

  it('текст: фокус на вариантах следующего пропуска', async () => {
    const page = await mountGame(MissingLettersPlay, { ...INITIAL.missingLetters, content: { format: 'text', ...twoGaps } })
    await page.get('.text-play-stage__choice').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(page.get('.text-play-stage__choice').element)
    expect(page.get('.text-play-stage__dock').attributes('aria-label')).toBe('Варианты для пропуска 2')
  })
})

describe('После заставки фокус на задании, а не в начале страницы', () => {
  it.each([
    ['анаграмма', AnagramPlay, INITIAL.anagram, '.anagram-board__progress'],
    ['кроссворд', CrosswordPlay, INITIAL.crossword, '.crossword-board__progress'],
    ['поиск слов', WordSearchPlay, INITIAL.wordSearch, '.ws-board__progress'],
    ['расставь по порядку', RankOrderPlay, INITIAL.rankOrder, '.rank-order-board__list'],
    ['открой пары', FlipPairsPlay, INITIAL.flipPairs, '.flip-pairs-board__grid'],
    ['сортировка по группам', GroupSortPlay, INITIAL.groupSort, '#group-sort-tray-title'],
    ['пропущенные буквы с вариантами', MissingLettersPlay, INITIAL.missingLetters, '.words-play-stage__slot'],
  ])('%s', async (_name, game, initial, target) => {
    const page = await mountGame(game, initial)
    expect(document.activeElement).toBe(page.get(target).element)
  })

  it('пазлы', async () => {
    const page = await mountGame(PuzzlePlay, INITIAL.puzzle)
    await page.get('img[hidden]').trigger('load')
    await flushPromises()
    expect(document.activeElement).toBe(page.get('.puzzle-board__progress').element)
  })
  it('расставь по порядку: фокус на тексте задания, а не на списке под ним', async () => {
    const page = await mountGame(RankOrderPlay, { ...INITIAL.rankOrder, prompt: 'От меньшей к большей' })
    expect(document.activeElement).toBe(page.get('.rank-order-board__prompt').element)
  })
})
