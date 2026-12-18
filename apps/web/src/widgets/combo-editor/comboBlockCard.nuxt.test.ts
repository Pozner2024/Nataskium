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
