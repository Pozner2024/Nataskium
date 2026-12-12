import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ShareActivityDialog from './ShareActivityDialog.vue'

describe('ShareActivityDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('показывает код, ссылку и SVG QR-код владельцу задания', async () => {
    const wrapper = await mountSuspended(ShareActivityDialog, {
      props: {
        open: true,
        title: 'Дроби',
        shareUrl: 'https://nataskium.com/play/abcdefghijklmnopqrstuv',
        joinCode: '4821',
      },
    })

    expect(wrapper.text()).toContain('4821')
    expect(wrapper.find('input[readonly]').element).toHaveProperty('value', 'https://nataskium.com/play/abcdefghijklmnopqrstuv')
    expect(wrapper.find('svg[role="img"] path').attributes('d')).toBeTruthy()
  })

  it('скрывает блок кода, если joinCode не передан', async () => {
    const wrapper = await mountSuspended(ShareActivityDialog, {
      props: {
        open: true,
        title: 'Дроби',
        shareUrl: 'https://nataskium.com/play/abcdefghijklmnopqrstuv',
        joinCode: null,
      },
    })

    expect(wrapper.find('.share-dialog__code').exists()).toBe(false)
    expect(wrapper.find('svg[role="img"] path').attributes('d')).toBeTruthy()
  })

  it('копирует код и ссылку в буфер обмена', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    const wrapper = await mountSuspended(ShareActivityDialog, {
      props: {
        open: true,
        title: 'Дроби',
        shareUrl: 'https://nataskium.com/play/abcdefghijklmnopqrstuv',
        joinCode: '4821',
      },
    })

    const buttons = wrapper.findAll('.share-dialog__action')
    await buttons[0]?.trigger('click')
    expect(writeText).toHaveBeenCalledWith('4821')

    await buttons[1]?.trigger('click')
    expect(writeText).toHaveBeenCalledWith('https://nataskium.com/play/abcdefghijklmnopqrstuv')
  })
})
