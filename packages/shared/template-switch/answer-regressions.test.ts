import { describe, expect, it } from 'vitest'
import type { QuizQuestion } from '../schemas'
import { isShortAnswerMatch } from '../short-answer'
import { convertActivity, getCompatibleTemplates, type ActivityBaseSettings, type ParsedActivity } from './index'

const SETTINGS: ActivityBaseSettings = {
  title: 'Проверка ответов',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: null,
  customGradingScale: null,
  group: 'languages',
  timer: { mode: 'none' },
  introTheme: 'nataskium-day',
}
const SEED = 'answer-regression'

function shortAnswerSource(answers: string[][]): ParsedActivity {
  return {
    type: 'shortanswer',
    settings: SETTINGS,
    questions: answers.map((variants, index) => ({
      text: `Question ${index + 1} ___`,
      imageId: null,
      answers: variants,
    })),
  }
}

describe('регрессии сопоставления допустимых ответов', () => {
  it('считает n! значимым, сохраняя обрезку обычной пунктуации', () => {
    expect(isShortAnswerMatch('n', ['n!'])).toBe(false)
    expect(isShortAnswerMatch('n!', ['n!'])).toBe(true)
    expect(isShortAnswerMatch('сахар!', ['сахар'])).toBe(true)
  })

  it.each(['matching', 'fillblanks'] as const)('скрывает %s при переставленных синонимах', (target) => {
    const source = shortAnswerSource([['Лондон', 'London'], ['London', 'Лондон']])
    expect(getCompatibleTemplates(source, SEED).compatibleTemplates).not.toContain(target)
    expect(convertActivity(source, target, SEED)).toBeNull()
  })

  it('не создаёт неоднозначный matching из combo', () => {
    const source: ParsedActivity = {
      type: 'combo',
      settings: SETTINGS,
      blocks: [
        { kind: 'shortanswer', question: { text: 'Столица Великобритании ___', imageId: null, answers: ['Лондон', 'London'] } },
        { kind: 'shortanswer', question: { text: 'Город на Темзе ___', imageId: null, answers: ['London', 'Лондон'] } },
      ],
    }
    expect(getCompatibleTemplates(source, SEED).compatibleTemplates).not.toContain('matching')
    expect(convertActivity(source, 'matching', SEED)).toBeNull()
  })

  it('не считает несовпадающие альтернативы неоднозначными', () => {
    const source = shortAnswerSource([['Лондон', 'London'], ['Париж', 'Paris']])
    expect(getCompatibleTemplates(source, SEED).compatibleTemplates).toContain('matching')
    expect(convertActivity(source, 'matching', SEED)?.type).toBe('matching')
  })
})

const IMG_A = '00000000-0000-4000-8000-00000000000a'
const IMG_B = '00000000-0000-4000-8000-00000000000b'
const IMG_C = '00000000-0000-4000-8000-00000000000c'
const IMG_D = '00000000-0000-4000-8000-00000000000d'

// «собака» — тоже животное: предлагать её неверным ответом к первому вопросу нельзя
const REPEATED_HINTS = [
  { word: 'кот', hint: 'Животное' },
  { word: 'собака', hint: ' животное ' },
  { word: 'роза', hint: 'Цветок' },
  { word: 'дуб', hint: 'Дерево' },
]
const WORDS = REPEATED_HINTS.map(({ word }) => word)

function missingLettersSource(items: { word: string; hint: string; imageId?: string }[]): ParsedActivity {
  return {
    type: 'missingletters',
    settings: SETTINGS,
    content: {
      format: 'words',
      answerMode: 'keyboard',
      items: items.map(({ word, hint, imageId }) => ({ word, hint, imageId: imageId ?? null, gaps: [{ start: 1, end: 2, distractors: [] }] })),
    },
  }
}

const REPEATED_SOURCES: Record<string, ParsedActivity> = {
  anagram: { type: 'anagram', settings: SETTINGS, items: REPEATED_HINTS },
  crossword: {
    type: 'crossword',
    settings: SETTINGS,
    content: {
      width: 10,
      height: 10,
      words: REPEATED_HINTS.map(({ word, hint }, index) => ({ word, clue: hint, row: index * 2, col: 0, direction: 'across' as const })),
    },
  },
  missingletters: missingLettersSource(REPEATED_HINTS),
  shortanswer: {
    type: 'shortanswer',
    settings: SETTINGS,
    questions: REPEATED_HINTS.map(({ word, hint }) => ({ text: hint, imageId: null, answers: [word] })),
  },
  combo: {
    type: 'combo',
    settings: SETTINGS,
    blocks: REPEATED_HINTS.map((item) => ({ kind: 'anagram' as const, item })),
  },
}

function quizOptions(source: ParsedActivity): Record<string, string[]> {
  const converted = convertActivity(source, 'quiz', SEED)
  if (converted?.type !== 'quiz') throw new Error('Expected quiz')
  return Object.fromEntries(
    converted.input.questions.map(({ options }) => [
      options.find((option) => option.isCorrect)!.text,
      options.filter((option) => !option.isCorrect).map((option) => option.text).sort(),
    ]),
  )
}

function shortAnswers(source: ParsedActivity): { text: string; answers: string[] }[] | undefined {
  const converted = convertActivity(source, 'shortanswer', SEED)
  return converted?.type === 'shortanswer'
    ? converted.input.questions.map(({ text, answers }) => ({ text, answers }))
    : undefined
}

describe('повтор подсказки у разных слов', () => {
  it.each(Object.entries(REPEATED_SOURCES))('%s → викторина: верный по смыслу ответ не становится неверным вариантом', (_type, source) => {
    expect(quizOptions(source)).toEqual({
      кот: ['дуб', 'роза'],
      собака: ['дуб', 'роза'],
      роза: WORDS.filter((word) => word !== 'роза').sort(),
      дуб: WORDS.filter((word) => word !== 'дуб').sort(),
    })
  })

  it('синоним из вопроса с тем же текстом тоже не становится неверным вариантом', () => {
    const source: ParsedActivity = {
      type: 'shortanswer',
      settings: SETTINGS,
      questions: [
        { text: 'Назовите цвет', imageId: null, answers: ['красный'] },
        { text: 'Назовите цвет', imageId: null, answers: ['синий', 'голубой'] },
        { text: 'Цвет неба', imageId: null, answers: ['голубой'] },
        { text: 'Цвет травы', imageId: null, answers: ['зелёный'] },
      ],
    }
    expect(quizOptions(source)['красный']).toEqual(['зелёный'])
  })

  it('комбо: учитываются все правильные варианты викторины с тем же вопросом', () => {
    const source: ParsedActivity = {
      type: 'combo',
      settings: SETTINGS,
      blocks: [
        { kind: 'anagram', item: { word: 'кот', hint: 'Животное' } },
        {
          kind: 'quiz',
          question: {
            text: ' Животное',
            imageId: null,
            options: [
              { text: 'собака', isCorrect: true, imageId: null },
              { text: 'лиса', isCorrect: true, imageId: null },
              { text: 'роза', isCorrect: false, imageId: null },
            ],
          },
        },
      ],
    }
    expect(quizOptions(source)['кот']).toEqual(['роза'])
  })

  it('один вопрос с разными картинками — это разные вопросы, варианты остаются', () => {
    const source = missingLettersSource([
      { word: 'кот', hint: 'Что на картинке?', imageId: IMG_A },
      { word: 'собака', hint: 'Что на картинке?', imageId: IMG_B },
      { word: 'роза', hint: 'Что на картинке?', imageId: IMG_C },
      { word: 'дуб', hint: 'Что на картинке?', imageId: IMG_D },
    ])
    expect(quizOptions(source)['кот']).toEqual(['дуб', 'роза', 'собака'])
    expect(shortAnswers(source)?.map(({ answers }) => answers)).toEqual([['кот'], ['собака'], ['роза'], ['дуб']])
  })

  it('один вопрос с одной и той же картинкой — повтор', () => {
    const source = missingLettersSource([
      { word: 'кот', hint: 'Что на картинке?', imageId: IMG_A },
      { word: 'зверь', hint: 'Что на картинке?', imageId: IMG_A },
      { word: 'роза', hint: 'Цветок' },
      { word: 'дуб', hint: 'Дерево' },
    ])
    expect(quizOptions(source)['кот']).toEqual(['дуб', 'роза'])
    expect(quizOptions(source)['зверь']).toEqual(['дуб', 'роза'])
    expect(shortAnswers(source)?.[0]?.answers).toEqual(['кот', 'зверь'])
  })

  it.each(['anagram', 'crossword', 'missingletters', 'combo'])('%s → краткий ответ: два ответа на один вопрос объединяются', (type) => {
    expect(shortAnswers(REPEATED_SOURCES[type]!)).toEqual([
      { text: 'Животное', answers: ['кот', 'собака'] },
      { text: 'Цветок', answers: ['роза'] },
      { text: 'Дерево', answers: ['дуб'] },
    ])
  })

  it('краткий ответ: если ответов больше двух, вопрос пропускается целиком', () => {
    const source: ParsedActivity = {
      type: 'anagram',
      settings: SETTINGS,
      items: [...REPEATED_HINTS, { word: 'лиса', hint: 'Животное' }, { word: 'камень', hint: 'Минерал' }],
    }
    expect(shortAnswers(source)?.map(({ text }) => text)).toEqual(['Цветок', 'Дерево', 'Минерал'])
  })

  describe('вопрос викторины с несколькими верными вариантами и тем же текстом', () => {
    function question(text: string, correct: string[], wrong: string): QuizQuestion {
      return {
        text,
        imageId: null,
        options: [
          ...correct.map((answer) => ({ text: answer, isCorrect: true, imageId: null })),
          { text: wrong, isCorrect: false, imageId: null },
        ],
      }
    }

    function sources(correct: string[]): [string, ParsedActivity][] {
      const questions = [
        question('Животное', ['кот'], 'камень'),
        question('животное', correct, 'роза'),
        question('Цветок', ['роза'], 'дуб'),
        question('Дерево', ['дуб'], 'кот'),
      ]
      return [
        ['quiz', { type: 'quiz', settings: SETTINGS, questions }],
        ['combo', { type: 'combo', settings: SETTINGS, blocks: questions.map((item) => ({ kind: 'quiz', question: item })) }],
      ]
    }

    it.each(sources(['собака', 'лиса']))('%s → краткий ответ: верных больше двух — вопрос пропускается', (_type, source) => {
      expect(shortAnswers(source)).toEqual([
        { text: 'Цветок', answers: ['роза'] },
        { text: 'Дерево', answers: ['дуб'] },
      ])
    })

    it.each(sources(['кот', 'собака']))('%s → краткий ответ: верных всего два — принимаются оба', (_type, source) => {
      expect(shortAnswers(source)?.[0]).toEqual({ text: 'Животное', answers: ['кот', 'собака'] })
    })
  })
})
