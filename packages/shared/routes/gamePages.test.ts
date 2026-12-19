import { describe, expect, it } from 'vitest'
import { ACTIVITY_KINDS } from '../schemas'
import { GAME_TYPE_SLUGS, gameTypePath, parseGameTypeSlug } from './gamePages'
import { editActivityPath, newActivityPath } from './teacherPages'

describe('gameTypePath', () => {
  it('ведёт на slug типа', () => {
    expect(gameTypePath('truefalse')).toBe('/games/true-false')
    expect(gameTypePath('fillblanks')).toBe('/games/fill-blanks')
  })
})

describe('parseGameTypeSlug', () => {
  it('распознаёт slug каждого типа', () => {
    expect(ACTIVITY_KINDS.map((kind) => parseGameTypeSlug(GAME_TYPE_SLUGS[kind]))).toEqual([...ACTIVITY_KINDS])
  })

  it('отклоняет чужие и служебные значения', () => {
    for (const slug of ['truefalse', 'fillblanks', 'gaps', '', 'Quiz', '__proto__', 'toString']) {
      expect(parseGameTypeSlug(slug)).toBeNull()
    }
  })
})

describe('newActivityPath', () => {
  it('ведёт в редактор нового задания каждого типа', () => {
    expect(ACTIVITY_KINDS.map(newActivityPath)).toEqual([
      '/teacher/quiz/new',
      '/teacher/matching/new',
      '/teacher/true-false/new',
      '/teacher/fill-blanks/new',
      '/teacher/group-sort/new',
      '/teacher/anagram/new',
      '/teacher/flip-pairs/new',
      '/teacher/crossword/new',
      '/teacher/word-search/new',
      '/teacher/rank-order/new',
      '/teacher/short-answer/new',
      '/teacher/missing-letters/new',
      '/teacher/puzzle/new',
      '/teacher/combo/new',
    ])
  })
})

describe('editActivityPath', () => {
  it('ведёт в редактор существующего задания каждого типа', () => {
    expect(ACTIVITY_KINDS.map((kind) => editActivityPath(kind, 'abc-123'))).toEqual([
      '/teacher/quiz/abc-123',
      '/teacher/matching/abc-123',
      '/teacher/true-false/abc-123',
      '/teacher/fill-blanks/abc-123',
      '/teacher/group-sort/abc-123',
      '/teacher/anagram/abc-123',
      '/teacher/flip-pairs/abc-123',
      '/teacher/crossword/abc-123',
      '/teacher/word-search/abc-123',
      '/teacher/rank-order/abc-123',
      '/teacher/short-answer/abc-123',
      '/teacher/missing-letters/abc-123',
      '/teacher/puzzle/abc-123',
      '/teacher/combo/abc-123',
    ])
  })
})
