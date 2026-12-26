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
})
