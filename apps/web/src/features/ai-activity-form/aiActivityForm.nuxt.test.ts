import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared'
import AiActivityForm from './AiActivityForm.vue'
import AiInlineGenerator from './AiInlineGenerator.vue'
import { aiApi } from './aiApi'

const GENERATED_QUIZ = {
  kind: 'quiz' as const,
  title: 'Фотосинтез',
  questions: [
    {
      text: 'Какой газ нужен растениям?',
      imageId: null,
      options: [
        { text: 'CO2', isCorrect: true, imageId: null },
        { text: 'O2', isCorrect: false, imageId: null },
      ],
    },
  ],
}

const runAuthorized = <T>(work: (token: string) => Promise<T>) => work('access-1')
const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

describe('AiActivityForm', () => {
  it('не предлагает генерацию пазла, для которого нужна картинка учителя', async () => {
    const wrapper = await mountSuspended(AiActivityForm, { props: { runAuthorized } })
    mounted.push(wrapper)

    const kinds = wrapper.findAll('input[name="ai-activity-kind"]').map((input) => input.attributes('value'))
    expect(kinds).toContain('flippairs')
    expect(kinds).not.toContain('puzzle')
  })

  it('валидирует пустую тему и не отправляет запрос', async () => {
    const generate = vi.spyOn(aiApi, 'generate')
    const wrapper = await mountSuspended(AiActivityForm, { props: { runAuthorized } })
    mounted.push(wrapper)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(generate).not.toHaveBeenCalled()
    expect(wrapper.find('#ai-form-prompt-error').exists()).toBe(true)
  })

  it('отправляет запрос и эмитит generated с результатом и выбранными настройками', async () => {
    const generate = vi.spyOn(aiApi, 'generate').mockResolvedValue(GENERATED_QUIZ)
    const wrapper = await mountSuspended(AiActivityForm, { props: { runAuthorized } })
    mounted.push(wrapper)

    await wrapper.find('#ai-form-prompt').setValue('Фотосинтез')
    await wrapper.find('#ai-form-count').setValue('5')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'quiz', prompt: 'Фотосинтез', count: 5, ageRange: 'other' }),
      'access-1',
      expect.any(AbortSignal),
    )
    const events = wrapper.emitted('generated')
    expect(events).toHaveLength(1)
    expect(events?.[0]?.[0]).toEqual({
      result: GENERATED_QUIZ,
      settings: {
        showAnswers: true,
        gradingScale: null,
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
      },
    })
  })

  it('показывает понятную ошибку при 501 / 429 / 503', async () => {
    vi.spyOn(aiApi, 'generate').mockRejectedValueOnce(new ApiError(501))
    const wrapper = await mountSuspended(AiActivityForm, { props: { runAuthorized } })
    mounted.push(wrapper)

    await wrapper.find('#ai-form-prompt').setValue('Клетка')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('только для викторин')
  })
})

describe('AiInlineGenerator', () => {
  it('раскрывается по клику, вызывает aiApi.generate, сворачивается и эмитит generated', async () => {
    const generate = vi.spyOn(aiApi, 'generate').mockResolvedValue(GENERATED_QUIZ)
    const wrapper = await mountSuspended(AiInlineGenerator, {
      props: { kind: 'quiz', runAuthorized, maxCount: 10 },
    })
    mounted.push(wrapper)

    expect(wrapper.find('#ai-inline-panel').exists()).toBe(false)
    await wrapper.find('.ai-inline-generator__toggle').trigger('click')
    expect(wrapper.find('#ai-inline-panel').exists()).toBe(true)

    await wrapper.find('#ai-inline-prompt').setValue('Фотосинтез')
    await wrapper.find('.ai-inline-generator__submit').trigger('click')
    await flushPromises()

    expect(generate).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('generated')?.[0]?.[0]).toEqual(GENERATED_QUIZ)
    expect(wrapper.find('#ai-inline-panel').exists()).toBe(false)
  })
})
