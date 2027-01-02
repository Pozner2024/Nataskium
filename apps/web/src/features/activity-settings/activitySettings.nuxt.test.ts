import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_TIME_LIMIT_SECONDS } from '@nataskium/shared/schemas'
import ActivitySettings from './ActivitySettings.vue'
import type { ActivitySettingsValue } from './types'

const BASE: ActivitySettingsValue = {
  showAnswers: true,
  gradingScale: null,
  introTheme: 'nataskium-night' as const,
  timer: { mode: 'none' },
}

const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

async function mountSettings(
  settings: ActivitySettingsValue = BASE,
  options: { disabled?: boolean } = {},
) {
  const wrapper = await mountSuspended(ActivitySettings, {
    props: { settings, disabled: options.disabled ?? false },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

function switchOf(wrapper: Awaited<ReturnType<typeof mountSettings>>, id: string) {
  return wrapper.find(`#${id}`)
}

function lastUpdate(wrapper: Awaited<ReturnType<typeof mountSettings>>): Partial<ActivitySettingsValue> | undefined {
  const events = wrapper.emitted('update')
  return events?.[events.length - 1]?.[0] as Partial<ActivitySettingsValue> | undefined
}

describe('ActivitySettings: события update и валидация', () => {
  it('не рендерит выбор раздела (#quiz-group)', async () => {
    const wrapper = await mountSettings()

    expect(wrapper.find('#quiz-group').exists()).toBe(false)
  })

  it('переключатель «показывать ответы» эмитит patch только с showAnswers', async () => {
    const wrapper = await mountSettings()

    await switchOf(wrapper, 'quiz-show-answers').setValue(false)

    expect(lastUpdate(wrapper)).toEqual({ showAnswers: false })
  })

  it('оценка: включение открывает шкалы без update, выбор шкалы и выключение эмитят gradingScale', async () => {
    const wrapper = await mountSettings()

    await switchOf(wrapper, 'quiz-grading').setValue(true)
    expect(wrapper.emitted('update')).toBeUndefined()
    expect(wrapper.find('input[name="quiz-scale"]').exists()).toBe(true)

    await switchOf(wrapper, 'quiz-grading').setValue(false)
    expect(wrapper.emitted('update')).toBeUndefined()

    await switchOf(wrapper, 'quiz-grading').setValue(true)
    await wrapper.find('input[name="quiz-scale"][value="five"]').setValue(true)
    expect(lastUpdate(wrapper)).toEqual({ gradingScale: 'five', customGradingScale: null })

    await wrapper.setProps({ settings: { ...BASE, gradingScale: 'five' } })
    await switchOf(wrapper, 'quiz-grading').setValue(false)
    expect(lastUpdate(wrapper)).toEqual({ gradingScale: null, customGradingScale: null })
  })

  it('оценка: внешняя смена props.settings.gradingScale синхронизирует состояние свитча', async () => {
    const wrapper = await mountSettings()
    expect((switchOf(wrapper, 'quiz-grading').element as HTMLInputElement).checked).toBe(false)

    await wrapper.setProps({ settings: { ...BASE, gradingScale: 'ten' } })
    expect((switchOf(wrapper, 'quiz-grading').element as HTMLInputElement).checked).toBe(true)
    expect(wrapper.find('input[name="quiz-scale"]').exists()).toBe(true)

    await wrapper.setProps({ settings: { ...BASE, gradingScale: null } })
    expect((switchOf(wrapper, 'quiz-grading').element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.find('input[name="quiz-scale"]').exists()).toBe(false)
  })

  it('таймер: none → stopwatch эмитит patch с mode stopwatch', async () => {
    const wrapper = await mountSettings()

    await wrapper.find('input[name="quiz-timer"][value="stopwatch"]').trigger('change')

    expect(lastUpdate(wrapper)).toEqual({ timer: { mode: 'stopwatch' } })
  })

  it('таймер: none → limit эмитит лимит по умолчанию', async () => {
    const wrapper = await mountSettings()

    await wrapper.find('input[name="quiz-timer"][value="limit"]').trigger('change')

    expect(lastUpdate(wrapper)).toEqual({ timer: { mode: 'limit', seconds: DEFAULT_TIME_LIMIT_SECONDS } })
  })

  it('таймер: limit → none эмитит mode none без секунд', async () => {
    const wrapper = await mountSettings({ ...BASE, timer: { mode: 'limit', seconds: 600 } })

    await wrapper.find('input[name="quiz-timer"][value="none"]').trigger('change')

    expect(lastUpdate(wrapper)).toEqual({ timer: { mode: 'none' } })
  })

  it('минуты лимита: 5 → 300 секунд; 0 и дробное — ошибка в validate() без update', async () => {
    const wrapper = await mountSettings({ ...BASE, timer: { mode: 'limit', seconds: 600 } })
    const minutes = wrapper.find('#quiz-time-limit')
    const vm = wrapper.vm as unknown as { validate: () => boolean }

    await minutes.setValue('5')
    expect(lastUpdate(wrapper)).toEqual({ timer: { mode: 'limit', seconds: 300 } })
    expect(vm.validate()).toBe(true)
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(false)

    const countBefore = wrapper.emitted('update')?.length ?? 0
    await minutes.setValue('0')
    expect(wrapper.emitted('update')?.length ?? 0).toBe(countBefore)
    expect(vm.validate()).toBe(false)
    await flushPromises()
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(true)

    await minutes.setValue('2.5')
    expect(wrapper.emitted('update')?.length ?? 0).toBe(countBefore)
    expect(vm.validate()).toBe(false)
    await flushPromises()
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(true)
  })
})

describe('ActivitySettings: отключённое состояние', () => {
  it('disabled — все поля заблокированы', async () => {
    const wrapper = await mountSettings({ ...BASE, timer: { mode: 'limit', seconds: 600 } }, { disabled: true })

    for (const selector of ['#quiz-show-answers', '#quiz-grading', 'input[name="quiz-timer"]', '#quiz-time-limit']) {
      for (const element of wrapper.findAll(selector)) expect(element.attributes('disabled'), selector).toBeDefined()
    }
  })
})

describe('ActivitySettings: визуальный стиль', () => {
  it('у каждого стиля превью экрана вопроса с тоном темы, скрытое от скринридера, и название', async () => {
    const wrapper = await mountSettings()
    const styles = wrapper.findAll('.activity-settings__style')
    expect(styles.map((style) => style.get('.activity-settings__style-name').text())).toEqual([
      'Nataskium: ночь',
      'Nataskium: день',
      'Теория вероятностей: светлая',
      'Теория вероятностей: тёмная',
      'Стереометрия',
      'Механика',
      'Природа света',
      'Вселенная',
      'Матрица',
      'Числовой код',
      'Пески времени',
      'Кристаллизация',
      'За пределами страницы',
      'Бабочка',
      'Солнечный стол',
      'Цветение',
      'Механизм знаний',
      'Меловая доска',
    ])
    const previews = styles.map((style) => style.get('.intro-theme-preview'))
    expect(previews[0]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[1]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[2]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[3]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[4]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[5]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[6]!.classes()).toContain('intro-theme-preview--light')
    for (const [index, key] of ['universe', 'matrix', 'cube', 'sands-of-time', 'crystallization', 'beyond-the-page'].entries()) {
      expect(previews[index + 7]!.classes()).toContain('intro-theme-preview--dark')
      expect(previews[index + 7]!.classes()).toContain(`intro-theme-preview--${key}`)
    }
    expect(previews[13]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[13]!.classes()).toContain('intro-theme-preview--butterfly')
    expect(previews[14]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[14]!.classes()).toContain('intro-theme-preview--sunny-desk')
    expect(previews[15]!.classes()).toContain('intro-theme-preview--light')
    expect(previews[15]!.classes()).toContain('intro-theme-preview--blossom')
    expect(previews[16]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[16]!.classes()).toContain('intro-theme-preview--knowledge-engine')
    expect(previews[17]!.classes()).toContain('intro-theme-preview--dark')
    expect(previews[17]!.classes()).toContain('intro-theme-preview--chalkboard')
    for (const preview of previews) expect(preview.attributes('aria-hidden')).toBe('true')
  })

  it('текущий стиль отмечен; выбор другого эмитит patch только с introTheme', async () => {
    const wrapper = await mountSettings()
    const radios = wrapper.findAll<HTMLInputElement>('input[name="quiz-style"]')
    expect(radios.map((radio) => radio.element.checked)).toEqual([true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false])

    await radios[1]!.setValue(true)

    expect(lastUpdate(wrapper)).toEqual({ introTheme: 'nataskium-day' })
    await radios[9]!.setValue(true)
    expect(lastUpdate(wrapper)).toEqual({ introTheme: 'cube' })
    await radios[12]!.setValue(true)
    expect(lastUpdate(wrapper)).toEqual({ introTheme: 'beyond-the-page' })
    await radios[15]!.setValue(true)
    expect(lastUpdate(wrapper)).toEqual({ introTheme: 'blossom' })
    await radios[16]!.setValue(true)
    expect(lastUpdate(wrapper)).toEqual({ introTheme: 'knowledge-engine' })
    await radios[17]!.setValue(true)
    expect(lastUpdate(wrapper)).toEqual({ introTheme: 'chalkboard' })
  })

  it('disabled — стили не выбрать', async () => {
    const wrapper = await mountSettings(BASE, { disabled: true })
    for (const radio of wrapper.findAll('input[name="quiz-style"]')) expect(radio.attributes('disabled')).toBeDefined()
  })
})

describe('ActivitySettings: своя шкала', () => {
  const OWN_SCALE = [
    { minPercent: 80, label: 'Супер' },
    { minPercent: 0, label: 'Ещё раз' },
  ]

  async function applyLastUpdate(wrapper: Awaited<ReturnType<typeof mountSettings>>): Promise<void> {
    await wrapper.setProps({ settings: { ...wrapper.props('settings'), ...lastUpdate(wrapper) } })
  }

  async function chooseScale(wrapper: Awaited<ReturnType<typeof mountSettings>>, scale: string): Promise<void> {
    await wrapper.find(`input[name="quiz-scale"][value="${scale}"]`).setValue(true)
    await applyLastUpdate(wrapper)
  }

  it('строки возвращаются после выбора другой шкалы', async () => {
    const wrapper = await mountSettings({ ...BASE, gradingScale: 'custom', customGradingScale: OWN_SCALE })

    await chooseScale(wrapper, 'five')
    expect(lastUpdate(wrapper)).toEqual({ gradingScale: 'five', customGradingScale: null })
    await chooseScale(wrapper, 'ten')
    await chooseScale(wrapper, 'custom')

    expect(lastUpdate(wrapper)).toEqual({ gradingScale: 'custom', customGradingScale: OWN_SCALE })
  })

  it('строки возвращаются после выключения и включения оценки', async () => {
    const wrapper = await mountSettings({ ...BASE, gradingScale: 'custom', customGradingScale: OWN_SCALE })

    await switchOf(wrapper, 'quiz-grading').setValue(false)
    await applyLastUpdate(wrapper)
    await switchOf(wrapper, 'quiz-grading').setValue(true)
    await chooseScale(wrapper, 'custom')

    expect(lastUpdate(wrapper)).toEqual({ gradingScale: 'custom', customGradingScale: OWN_SCALE })
  })
})
