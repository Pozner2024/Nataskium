import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import ComboBlockCard from './components/ComboBlockCard.vue'
import { useComboEditorStore } from './store'

it('выбирает верный ответ из двух вариантов и защищает единственный верный от удаления', async () => {
  const wrapper = await mountSuspended(ComboBlockCard, {
    props: { index: 0, isLast: true, canRemove: false, disabled: false, fieldError: () => undefined, uploadImage: vi.fn() },
  })
  const store = useComboEditorStore()
  store.activity.blocks = [{
    kind: 'quiz',
    question: {
      text: 'Столица Франции?',
      imageId: null,
      options: [
        { text: 'Париж', imageId: null, isCorrect: true },
        { text: 'Рим', imageId: null, isCorrect: false },
      ],
    },
  }]
  await wrapper.vm.$nextTick()

  const choices = wrapper.findAll<HTMLInputElement>('input[type=radio]')
  expect(choices.map((choice) => choice.element.checked)).toEqual([true, false])
  await choices[1]!.setValue(true)
  expect(choices.map((choice) => choice.element.checked)).toEqual([false, true])

  store.addQuizOption(0)
  await wrapper.vm.$nextTick()
  const removeButtons = wrapper.findAll<HTMLButtonElement>('.combo-block-card__icon-remove')
  expect(removeButtons.map((button) => button.element.disabled)).toEqual([false, true, false])
  store.removeQuizOption(0, 1)
  expect(wrapper.findAll('input[type=checkbox]')).toHaveLength(3)
  wrapper.unmount()
})

it('редактирует блок missingletters (клики по буквам и вес) и rankorder (карточки и вес)', async () => {
  const store = useComboEditorStore()
  store.reset()
  store.activity.blocks = [
    { kind: 'missingletters', answerMode: 'keyboard', item: { word: 'молоко', hint: '', imageId: null, gaps: [] } },
    {
      kind: 'rankorder',
      content: {
        prompt: '',
        startLabel: '',
        endLabel: '',
        items: [
          { text: 'А', imageId: null },
          { text: 'Б', imageId: null },
          { text: 'В', imageId: null },
        ],
      },
    },
  ]

  const mlWrapper = await mountSuspended(ComboBlockCard, {
    props: { index: 0, isLast: false, canRemove: true, disabled: false, fieldError: () => undefined, uploadImage: vi.fn() },
  })
  const tiles = mlWrapper.findAll('.combo-ml-editor__tile')
  expect(tiles).toHaveLength(6)
  await tiles[1]!.trigger('click')
  await tiles[3]!.trigger('click')
  expect(store.activity.blocks[0]?.kind === 'missingletters' && store.activity.blocks[0].item.gaps).toHaveLength(2)
  expect(mlWrapper.find('.combo-block-card__weight').text()).toContain('2')
  mlWrapper.unmount()

  const roWrapper = await mountSuspended(ComboBlockCard, {
    props: { index: 1, isLast: true, canRemove: true, disabled: false, fieldError: () => undefined, uploadImage: vi.fn() },
  })
  expect(roWrapper.find('.combo-block-card__weight').text()).toContain('3')
  await roWrapper.find('.combo-ro-editor__add').trigger('click')
  expect(roWrapper.find('.combo-block-card__weight').text()).toContain('4')
  roWrapper.unmount()
})
