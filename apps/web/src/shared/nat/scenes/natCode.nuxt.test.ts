import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { playCodePulseSound } from '../lib/natSounds'
import { provideNatStill } from '../lib/natStill'
import NatCode from './NatCode.vue'

vi.mock('../lib/natSounds', () => ({ playCodePulseSound: vi.fn() }))

const WAVE_MS = 800
const SMILE_MS = 1000
const LABEL = 'Информатика: запустить волну'

const Library = defineComponent({
  setup() {
    provideNatStill(8000)
    return () => h(NatCode, { ariaLabel: LABEL })
  },
})

let wrapper: VueWrapper | undefined
let emitIntersection: (isIntersecting: boolean) => void
let hidden: boolean
let reduced: boolean
let media: EventTarget
const disconnect = vi.fn()

beforeEach(() => {
  hidden = false
  reduced = false
  media = Object.defineProperty(new EventTarget(), 'matches', { get: () => reduced })
  disconnect.mockClear()
  vi.mocked(playCodePulseSound).mockReset()
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.stubGlobal('matchMedia', () => media)
  vi.stubGlobal('IntersectionObserver', class {
    constructor(notify: (entries: Partial<IntersectionObserverEntry>[]) => void) {
      emitIntersection = (isIntersecting) => notify([{ isIntersecting }])
    }

    observe() {}
    disconnect() { disconnect() }
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function mountCode(inLibrary = false) {
  wrapper = await mountSuspended(inLibrary ? Library : NatCode)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  emitIntersection(true)
  await nextTick()
  return wrapper
}

const isRunning = (scene: VueWrapper) => scene.get('button').classes().includes('nat-code--running')
const hasWave = (scene: VueWrapper) => scene.find('.nat-code__rain--pulse').exists()
const hasHappyEyes = (scene: VueWrapper) => scene.find('.nat-figure--happy .nat-figure__eyes-happy').exists()

describe('NatCode', () => {
  it('подаёт сигнал только по нажатию и гасит его при скрытии вкладки', async () => {
    const stop = vi.fn()
    vi.mocked(playCodePulseSound).mockReturnValue(stop)
    const scene = await mountCode()
    expect(playCodePulseSound).not.toHaveBeenCalled()

    await scene.get('button').trigger('click')
    expect(playCodePulseSound).toHaveBeenCalledOnce()
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    expect(stop).toHaveBeenCalledOnce()

    await scene.get('button').trigger('click')
    expect(playCodePulseSound).toHaveBeenCalledOnce()
  })

  it('сохраняет дорожки и расположение Ната из макета; в библиотеке код течёт без наведения', async () => {
    const scene = await mountCode(true)
    expect(scene.get('button').attributes('aria-label')).toBe(LABEL)
    expect(scene.get('button').attributes('type')).toBe('button')
    expect(scene.get('svg').attributes('viewBox')).toBe('-12 -8 536 455')
    expect(scene.get('.nat-code__figure').attributes('transform')).toBe('translate(59 20) scale(.77)')
    expect(scene.findAll('.nat-code__stream')).toHaveLength(25)
    expect(scene.findAll('.nat-code__digit')).toHaveLength(350)
    expect(scene.findAll('.nat-code__stream')[0]?.text()).toBe('0111001110')
    expect(isRunning(scene)).toBe(true)
    expect(hasWave(scene)).toBe(false)
    expect(hasHappyEyes(scene)).toBe(false)
  })

  it('кнопка подсвечивает только дорожки, улыбается глазами секунду и не останавливает дождь', async () => {
    const scene = await mountCode()
    expect(scene.get('button').attributes('aria-label')).toMatch(/^Нат-информатик/)
    await scene.get('button').trigger('click')

    expect(scene.get('.nat-code__rain').classes()).toContain('nat-code__rain--pulse')
    expect(hasHappyEyes(scene)).toBe(true)
    expect(isRunning(scene)).toBe(true)
    vi.advanceTimersByTime(WAVE_MS)
    await nextTick()

    expect(hasWave(scene)).toBe(false)
    expect(hasHappyEyes(scene)).toBe(true)
    expect(isRunning(scene)).toBe(true)
    vi.advanceTimersByTime(SMILE_MS - WAVE_MS)
    await nextTick()
    expect(hasHappyEyes(scene)).toBe(false)
  })

  it('пауза вне экрана и в скрытой вкладке снимает волну и улыбку без оставшихся таймеров', async () => {
    const scene = await mountCode()
    await scene.get('button').trigger('click')
    expect(vi.getTimerCount()).toBe(2)

    emitIntersection(false)
    await nextTick()
    expect(isRunning(scene)).toBe(false)
    expect(hasWave(scene)).toBe(false)
    expect(hasHappyEyes(scene)).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    emitIntersection(true)
    await scene.get('button').trigger('click')
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()
    expect(isRunning(scene)).toBe(false)
    expect(hasWave(scene)).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await scene.get('button').trigger('click')
    expect(isRunning(scene)).toBe(true)
    expect(hasWave(scene)).toBe(true)
    scene.unmount()
    wrapper = undefined

    expect(disconnect).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('при сокращении движения оставляет статический код и улыбку без бегущей волны', async () => {
    reduced = true
    const scene = await mountCode()
    expect(isRunning(scene)).toBe(false)

    await scene.get('button').trigger('click')
    expect(hasWave(scene)).toBe(false)
    expect(hasHappyEyes(scene)).toBe(true)
    expect(vi.getTimerCount()).toBe(1)

    reduced = false
    media.dispatchEvent(new Event('change'))
    await scene.get('button').trigger('click')
    expect(isRunning(scene)).toBe(true)
    expect(hasWave(scene)).toBe(true)

    reduced = true
    media.dispatchEvent(new Event('change'))
    await nextTick()
    expect(isRunning(scene)).toBe(false)
    expect(hasWave(scene)).toBe(false)
  })
})
