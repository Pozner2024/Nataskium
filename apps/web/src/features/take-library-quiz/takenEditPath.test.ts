import { describe, expect, it } from 'vitest'
import { takenEditPath } from './takenEditPath'

describe('takenEditPath', () => {
  it('викторина — редактор викторины', () => {
    expect(takenEditPath({ quizId: 'q1', type: 'quiz' })).toBe('/teacher/quiz/q1')
  })

  it('сопоставление — редактор сопоставления', () => {
    expect(takenEditPath({ quizId: 'm1', type: 'matching' })).toBe('/teacher/matching/m1')
  })

  it('да/нет — редактор да/нет', () => {
    expect(takenEditPath({ quizId: 't1', type: 'truefalse' })).toBe('/teacher/true-false/t1')
  })

  it('заполнение пропусков — редактор заполнения пропусков', () => {
    expect(takenEditPath({ quizId: 'f1', type: 'fillblanks' })).toBe('/teacher/fill-blanks/f1')
  })
})
