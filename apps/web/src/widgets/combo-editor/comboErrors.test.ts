import { describe, expect, it } from 'vitest'
import {
  ANAGRAM_WORD_MIN_LENGTH,
  MAX_RANK_ORDER_ITEMS,
  MIN_MISSING_LETTERS_DISTRACTORS,
  MIN_MISSING_LETTERS_GAP_LENGTH,
  MIN_RANK_ORDER_ITEMS,
  MISSING_LETTERS_WORD_MAX_LENGTH,
  MISSING_LETTERS_WORD_MIN_LENGTH,
} from '@nataskium/shared/schemas'
import { issueText } from './comboErrors'

const stubTranslate = (key: string, params?: Record<string, unknown>) =>
  params && Object.keys(params).length > 0 ? `${key}:${JSON.stringify(params)}` : key

describe('comboErrors issueText', () => {
  it('не путает ошибку короткого слова анаграммы с длиной слова missingletters', () => {
    const anagramText = issueText('blocks.0.item.word', {
      message: `Word must be at least ${ANAGRAM_WORD_MIN_LENGTH} characters`,
    }, stubTranslate)
    expect(anagramText).toBe(`teacher.anagramEditor.errors.wordMin:${JSON.stringify({ min: ANAGRAM_WORD_MIN_LENGTH })}`)

    const missingLettersText = issueText('blocks.1.item.word', {
      message: `Word must be ${MISSING_LETTERS_WORD_MIN_LENGTH} to ${MISSING_LETTERS_WORD_MAX_LENGTH} characters`,
    }, stubTranslate)
    expect(missingLettersText).toBe(
      `teacher.missingLettersEditor.errors.wordLength:${JSON.stringify({
        min: MISSING_LETTERS_WORD_MIN_LENGTH,
        max: MISSING_LETTERS_WORD_MAX_LENGTH,
      })}`,
    )
  })

  it('маппит ошибки анаграммы, пропущенных букв и расстановки по порядку', () => {
    expect(issueText('blocks.0.item.word', { message: 'Word must not contain spaces' }, stubTranslate)).toBe(
      'teacher.anagramEditor.errors.noSpaces',
    )
    expect(issueText('blocks.0.item.word', { message: 'Word must have at least 2 different characters' }, stubTranslate)).toBe(
      'teacher.anagramEditor.errors.distinctChars',
    )
    expect(
      issueText('blocks.1.item.gaps.0.distractors', { message: `At least ${MIN_MISSING_LETTERS_DISTRACTORS} distractor is required` }, stubTranslate),
    ).toBe(`teacher.missingLettersEditor.errors.distractorsMin:${JSON.stringify({ min: MIN_MISSING_LETTERS_DISTRACTORS })}`)
    expect(
      issueText('blocks.1.item.gaps.0', { message: `Gap length must be ${MIN_MISSING_LETTERS_GAP_LENGTH} to 4` }, stubTranslate),
    ).toBe(`teacher.missingLettersEditor.errors.gapLength:${JSON.stringify({ min: MIN_MISSING_LETTERS_GAP_LENGTH, max: 4 })}`)
    expect(issueText('blocks.2.content.items.1.text', { message: 'Duplicate item' }, stubTranslate)).toBe(
      'teacher.rankOrderEditor.errors.duplicateItem',
    )
    expect(
      issueText('blocks.2.content.items', { message: `At least ${MIN_RANK_ORDER_ITEMS} items are required` }, stubTranslate),
    ).toBe(`teacher.rankOrderEditor.errors.itemsMin:${JSON.stringify({ min: MIN_RANK_ORDER_ITEMS })}`)
    expect(
      issueText('blocks.2.content.items', { message: `At most ${MAX_RANK_ORDER_ITEMS} items are allowed` }, stubTranslate),
    ).toBe(`teacher.rankOrderEditor.errors.itemsMax:${JSON.stringify({ max: MAX_RANK_ORDER_ITEMS })}`)
  })
})
