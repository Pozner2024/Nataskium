import { describe, expect, it } from 'vitest'
import {
  MAX_GROUP_SORT_GROUPS,
  MIN_GROUP_SORT_TOTAL_ITEMS,
  groupSortInputSchema,
  playGroupSortFinishInputSchema,
  playGroupSortResponseSchema,
} from './groupSort'

const VALID_INPUT = {
  title: 'Фрукты и овощи',
  showAnswers: true,
  gradingScale: 'five' as const,
  group: 'other',
  timer: { mode: 'none' as const },
  introTheme: 'nataskium-night' as const,
  groups: [
    { name: 'Фрукты', items: ['Яблоко', 'Груша'] },
    { name: 'Овощи', items: ['Морковь', 'Огурец'] },
  ],
}

describe('groupSort schemas', () => {
  it('принимает валидное задание с 2–4 группами и 4+ уникальными карточками', () => {
    const parsed = groupSortInputSchema.safeParse(VALID_INPUT)
    expect(parsed.success).toBe(true)
  })

  it('отклоняет меньше 2 или больше 4 групп', () => {
    expect(groupSortInputSchema.safeParse({ ...VALID_INPUT, groups: [VALID_INPUT.groups[0]] }).success).toBe(false)
    const fiveGroups = Array.from({ length: MAX_GROUP_SORT_GROUPS + 1 }, (_, i) => ({
      name: `Группа ${i + 1}`,
      items: [`Элемент ${i + 1}`],
    }))
    expect(groupSortInputSchema.safeParse({ ...VALID_INPUT, groups: fiveGroups }).success).toBe(false)
  })

  it('отклоняет меньше 4 карточек всего', () => {
    const tooFew = {
      ...VALID_INPUT,
      groups: [
        { name: 'Фрукты', items: ['Яблоко', 'Груша'] },
        { name: 'Овощи', items: ['Морковь'] },
      ],
    }
    const parsed = groupSortInputSchema.safeParse(tooFew)
    expect(parsed.success).toBe(false)
    expect(MIN_GROUP_SORT_TOTAL_ITEMS).toBe(4)
  })

  it('отклоняет дубли названий групп и дубли карточек между группами без учёта регистра', () => {
    const dupGroup = {
      ...VALID_INPUT,
      groups: [
        { name: 'Фрукты', items: ['Яблоко', 'Груша'] },
        { name: '  фрукты ', items: ['Морковь', 'Огурец'] },
      ],
    }
    expect(groupSortInputSchema.safeParse(dupGroup).success).toBe(false)

    const dupItem = {
      ...VALID_INPUT,
      groups: [
        { name: 'Фрукты', items: ['Яблоко', 'Груша'] },
        { name: 'Овощи', items: ['яблоко', 'Огурец'] },
      ],
    }
    expect(groupSortInputSchema.safeParse(dupItem).success).toBe(false)
  })

  it('playGroupSortResponseSchema strict отклоняет лишние поля', () => {
    const base = {
      type: 'groupsort',
      title: 'Тест',
      showAnswers: true,
      version: 'v1',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      groups: ['Фрукты', 'Овощи'],
      items: ['Яблоко', 'Морковь', 'Груша', 'Огурец'],
    }
    expect(playGroupSortResponseSchema.safeParse(base).success).toBe(true)
    expect(playGroupSortResponseSchema.safeParse({ ...base, answers: [] }).success).toBe(false)
  })

  it('playGroupSortFinishInputSchema отклоняет дубликаты item и невалидный groupIndex', () => {
    expect(
      playGroupSortFinishInputSchema.safeParse({
        version: 'v1',
        answers: [
          { item: 'Яблоко', groupIndex: 0 },
          { item: 'яблоко', groupIndex: 1 },
          { item: 'Морковь', groupIndex: 1 },
          { item: 'Огурец', groupIndex: null },
        ],
      }).success,
    ).toBe(false)

    expect(
      playGroupSortFinishInputSchema.safeParse({
        version: 'v1',
        answers: [
          { item: 'Яблоко', groupIndex: MAX_GROUP_SORT_GROUPS },
          { item: 'Груша', groupIndex: 0 },
          { item: 'Морковь', groupIndex: 1 },
          { item: 'Огурец', groupIndex: 1 },
        ],
      }).success,
    ).toBe(false)
  })
})
