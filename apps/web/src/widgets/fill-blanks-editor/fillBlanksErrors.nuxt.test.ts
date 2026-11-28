import { describe, expect, it } from 'vitest'
import { issueText, SYNTAX_ERROR_MESSAGES } from './fillBlanksErrors'

const t = (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key)

describe('fillBlanksErrors.issueText', () => {
  it('синтаксические ошибки скобок переводятся в соответствующие ключи', () => {
    expect(issueText('text', { message: SYNTAX_ERROR_MESSAGES.emptyBlank }, t)).toBe('teacher.fillBlanksEditor.errors.emptyBlank')
    expect(issueText('text', { message: SYNTAX_ERROR_MESSAGES.unclosedBracket }, t)).toBe('teacher.fillBlanksEditor.errors.unclosedBracket')
    expect(issueText('text', { message: SYNTAX_ERROR_MESSAGES.strayBracket }, t)).toBe('teacher.fillBlanksEditor.errors.strayBracket')
    expect(issueText('text', { message: SYNTAX_ERROR_MESSAGES.nestedBracket }, t)).toBe('teacher.fillBlanksEditor.errors.nestedBracket')
    expect(issueText('text', { message: SYNTAX_ERROR_MESSAGES.blankNewline }, t)).toBe('teacher.fillBlanksEditor.errors.blankNewline')
  })

  it('ошибки заголовка, группы и списков пропусков/сегментов маппятся корректно', () => {
    expect(issueText('title', { message: 'Text is required' }, t)).toBe('teacher.fillBlanksEditor.errors.required')
    expect(issueText('title', { message: 'Text must be at most 100 characters' }, t)).toContain('teacher.fillBlanksEditor.errors.tooLong')
    expect(issueText('group', { message: 'Invalid group' }, t)).toBe('teacher.fillBlanksEditor.errors.groupRequired')
    expect(issueText('blanks', { message: 'At least 2 blanks are required' }, t)).toContain('teacher.fillBlanksEditor.errors.blanksMin')
    expect(issueText('blanks', { message: 'At most 20 blanks are allowed' }, t)).toContain('teacher.fillBlanksEditor.errors.blanksMax')
    expect(issueText('segments', { message: 'Text must contain at least one non-empty segment' }, t)).toBe(
      'teacher.fillBlanksEditor.errors.textSurroundingRequired',
    )
    expect(issueText('segments', { message: 'Total text length must be at most 3000 characters' }, t)).toContain(
      'teacher.fillBlanksEditor.errors.textTooLong',
    )
    expect(issueText('segments.0', { message: 'Text contains invalid characters' }, t)).toBe(
      'teacher.fillBlanksEditor.errors.invalidChars',
    )
  })

  it('ошибка конкретного пропуска и дубликат с номером партнёра', () => {
    expect(issueText('blanks.1', { message: 'Duplicate text', partner: 1 }, t)).toBe(
      'teacher.fillBlanksEditor.errors.duplicateBlank:{"n":2,"partner":1}',
    )
    expect(issueText('blanks.0', { message: 'Text must be at most 60 characters' }, t)).toContain(
      'teacher.fillBlanksEditor.errors.blankTooLong',
    )
    expect(issueText('blanks.0', { message: 'Unknown error' }, t)).toBe('teacher.fillBlanksEditor.errors.invalid')
  })
})
