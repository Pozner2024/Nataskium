import { describe, expect, it } from 'vitest'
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
