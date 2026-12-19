import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import ActivityTypePicker from './ActivityTypePicker.vue'

describe('ActivityTypePicker', () => {
  it('показывает все типы по порядку', async () => {
    const wrapper = await mountSuspended(ActivityTypePicker)

    const names = wrapper.findAll('.game-type-card__name').map((item) => item.text())
    expect(names).toEqual([
      'Викторина',
      'Сопоставление',
      'Да/нет',
      'Заполнение пропусков',
      'Сортировка по группам',
      'Анаграмма',
      'Открой пары',
      'Кроссворд',
      'Поиск слов',
      'Расставь по порядку',
      'Короткий ответ',
      'Пропущенные буквы',
      'Пазлы',
      'Комбинированное задание',
    ])
  })

  it('клик по карточке отдаёт тип', async () => {
    const wrapper = await mountSuspended(ActivityTypePicker)

    await wrapper.findAll('button.game-type-card')[2]?.trigger('click')
    await wrapper.findAll('button.game-type-card')[3]?.trigger('click')

    expect(wrapper.emitted('select')).toEqual([['truefalse'], ['fillblanks']])
  })
})
