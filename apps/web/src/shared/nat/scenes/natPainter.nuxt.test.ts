import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { preparePainterDipSound, preparePainterStrokeSound } from '../lib/natSounds'
import { provideNatStill } from '../lib/natStill'
import NatPainter from './NatPainter.vue'

vi.mock('../lib/natSounds', () => ({ preparePainterDipSound: vi.fn(), preparePainterStrokeSound: vi.fn() }))

const FIRST_PAINT_MS = 1700
const FIRST_DRAW_FRAME_MS = 20
const BETWEEN_PAINTS_MS = 6500
const DRAW_FRAME_MS = 850
const DIP_CONTACT_MS = 500
const MOTION_END_MS = 2400
const NATIVE_JOY_MS = 1500
const COLORS = ['#4573F4', '#5BA339', '#E98D34', '#C67127']
const MOCKUP_BRUSH_TRANSFORM = 'translate(345 468) rotate(26)'

const SleepingLibrary = defineComponent({
  setup() {
    provideNatStill(8000)
    return () => h(NatPainter)
  },
})

let wrapper: VueWrapper | undefined
let now: number
let hidden: boolean
let reduceMotion: boolean
let media: EventTarget
let frameCounter: number
let frames: Map<number, FrameRequestCallback>
let observers: ((shown: boolean) => void)[]
const disconnect = vi.fn()

beforeEach(() => {
  now = 0
  hidden = false
  reduceMotion = false
  media = new EventTarget()
  frameCounter = 0
  frames = new Map()
  observers = []
  disconnect.mockClear()
  vi.mocked(preparePainterDipSound).mockReset()
  vi.mocked(preparePainterStrokeSound).mockReset()
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('matchMedia', () => Object.defineProperty(media, 'matches', { get: () => reduceMotion, configurable: true }))
  vi.stubGlobal('requestAnimationFrame', (work: FrameRequestCallback) => {
    frames.set(++frameCounter, work)
    return frameCounter
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(notify: (entries: Partial<IntersectionObserverEntry>[]) => void) {
      observers.push((shown) => notify([{ isIntersecting: shown }]))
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

async function mountPainter(isStill = false) {
  wrapper = await mountSuspended(isStill ? SleepingLibrary : NatPainter)
  // mountSuspended сам ждёт настоящие таймеры, а сцена начнёт отсчёт после IntersectionObserver.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  setVisible(true)
  await nextTick()
  return wrapper
}

function setVisible(shown: boolean) {
  observers.forEach((notify) => notify(shown))
}

function setHidden(next: boolean) {
  hidden = next
  document.dispatchEvent(new Event('visibilitychange'))
}

async function advance(ms: number) {
  now += ms
  vi.advanceTimersByTime(ms)
  const scheduled = [...frames.values()]
  frames.clear()
  scheduled.forEach((frame) => frame(now))
  await nextTick()
}

function hasHappyEyes(scene: VueWrapper) {
  return scene.find('.nat-figure--happy .nat-figure__eyes-happy').exists()
}

function getPhase(scene: VueWrapper) {
  return scene.get('.nat-painter__scene').attributes('data-phase')
}

function brushTip(scene: VueWrapper) {
  const match = scene.get('.nat-painter__brush').attributes('transform')?.match(/^translate\((.*?)\)/)
  return match?.[1]
}

function brushPaint(scene: VueWrapper) {
  return scene.get('.nat-painter__brush-paint').attributes('fill')
}

function paletteContact(scene: VueWrapper, swatch: number) {
  const well = scene.findAll('.nat-painter__well')[swatch]!
  const x = Number(well.attributes('x')) - 94
  const y = Number(well.attributes('y')) - 80
  const tilt = -17 * Math.PI / 180
  return [118 + x * Math.cos(tilt) - y * Math.sin(tilt), 404 + x * Math.sin(tilt) + y * Math.cos(tilt)]
    .map((value) => value.toFixed(2)).join(' ')
}

describe('NatPainter', () => {
  it('периодически рисует брендовые дуги даже в спящей библиотеке: кисть совпадает с концом мазка', async () => {
    const scene = await mountPainter(true)
    const stroke = () => scene.get('.nat-painter__arc').attributes('d') ?? ''
    expect(scene.find('.nat-painter__arc').exists()).toBe(false)
    expect(scene.get('svg').attributes('viewBox')).toBe('-50 -28 610 610')
    expect(scene.get('.nat-painter__palette').attributes('transform')).toBe('translate(24 324) rotate(-17 94 80)')
    expect(scene.findAll('.nat-painter__well').map((well) => well.attributes('data-color'))).toEqual(COLORS)
    expect([...new Set(scene.findAll('linearGradient[gradientUnits="userSpaceOnUse"] stop').map((stop) => stop.attributes('stop-color')))]).toEqual(COLORS.slice(0, 3).reverse())
    expect(scene.get('button').classes()).toContain('nat-robot--paused')
    expect(frames.size).toBe(0)

    await advance(FIRST_PAINT_MS)
    await advance(DRAW_FRAME_MS)
    expect(getPhase(scene)).toBe('draw')
    expect(stroke()).toMatch(/ Q/)
    expect(stroke().endsWith(brushTip(scene) ?? 'NO TIP')).toBe(true)

    await advance(MOTION_END_MS)
    expect(getPhase(scene)).toBe('rest')
    expect(scene.find('.nat-painter__arc').exists()).toBe(false)
    expect(frames.size).toBe(0)
    await advance(BETWEEN_PAINTS_MS)
    expect(getPhase(scene)).toBe('draw')
  })

  it('две капли над кистью остаются на месте во время рисования и погружения кисти', async () => {
    const scene = await mountPainter()
    const drops = scene.get('.nat-painter__drops')
    const brush = scene.get('.nat-painter__brush')
    const staticDrops = () => drops.findAll('ellipse, circle').map((drop) => drop.attributes())
    const original = staticDrops()
    expect(original).toHaveLength(2)
    expect(drops.element.closest('.nat-painter__brush')).toBeNull()

    await advance(FIRST_PAINT_MS)
    await advance(DRAW_FRAME_MS)
    expect(brush.attributes('transform')).not.toBe(MOCKUP_BRUSH_TRANSFORM)
    expect(drops.attributes('transform')).toBe(MOCKUP_BRUSH_TRANSFORM)
    expect(staticDrops()).toEqual(original)

    await scene.get('button').trigger('click')
    await advance(DIP_CONTACT_MS)
    expect(getPhase(scene)).toBe('dip')
    expect(brush.attributes('transform')).not.toBe(MOCKUP_BRUSH_TRANSFORM)
    expect(drops.attributes('transform')).toBe(MOCKUP_BRUSH_TRANSFORM)
    expect(staticDrops()).toEqual(original)
  })

  it('при контакте кисти с краской Нат улыбается штатными глазами и не рисует рот', async () => {
    const scene = await mountPainter()
    const button = scene.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-label')).toMatch(/^Нат-художник/)
    expect(scene.get('.nat-painter__brush').attributes('transform')).toBe(MOCKUP_BRUSH_TRANSFORM)
    expect(hasHappyEyes(scene)).toBe(false)

    await button.trigger('click')
    expect(getPhase(scene)).toBe('dip')
    await advance(DIP_CONTACT_MS)
    expect(brushTip(scene)).toBe(paletteContact(scene, 2))
    expect(hasHappyEyes(scene)).toBe(true)
    expect(scene.find('.nat-painter__smile').exists()).toBe(false)

    await advance(MOTION_END_MS)
    expect(getPhase(scene)).toBe('rest')
    expect(scene.get('.nat-painter__brush').attributes('transform')).toBe(MOCKUP_BRUSH_TRANSFORM)
    expect(hasHappyEyes(scene)).toBe(false)
  })

  it('берёт цвет только при контакте и сохраняет его до следующего касания, включая рисование дуги', async () => {
    const scene = await mountPainter()
    const button = scene.get('button')
    expect(brushPaint(scene)).toMatch(/-orange\)$/)

    for (const [before, after] of [['orange', 'orange'], ['orange', 'blue'], ['blue', 'green']]) {
      await button.trigger('click')
      await advance(DIP_CONTACT_MS / 2)
      expect(brushPaint(scene)).toContain('-' + before + ')')
      await advance(DIP_CONTACT_MS / 2)
      expect(brushPaint(scene)).toContain('-' + after + ')')
      await advance(MOTION_END_MS)
      expect(getPhase(scene)).toBe('rest')
      expect(brushPaint(scene)).toContain('-' + after + ')')
    }

    await advance(BETWEEN_PAINTS_MS)
    await advance(DRAW_FRAME_MS)
    expect(getPhase(scene)).toBe('draw')
    expect(scene.get('.nat-painter__arc').attributes('stroke')).toMatch(/-arcPaint\)$/)
    expect(brushPaint(scene)).toMatch(/-green\)$/)

    await button.trigger('click')
    await advance(DIP_CONTACT_MS / 2)
    expect(brushPaint(scene)).toMatch(/-green\)$/)
    await advance(DIP_CONTACT_MS / 2)
    expect(brushPaint(scene)).toMatch(/-ember\)$/)
  })

  it('плюх звучит один раз на контакте кисти с краской и затихает при выходе', async () => {
    const stopDip = vi.fn()
    const playDip = vi.fn(() => stopDip)
    vi.mocked(preparePainterDipSound).mockReturnValue(playDip)
    const scene = await mountPainter()

    await scene.get('button').trigger('click')
    expect(preparePainterDipSound).toHaveBeenCalledOnce()
    await advance(449)
    expect(playDip).not.toHaveBeenCalled()
    await advance(1)
    expect(playDip).toHaveBeenCalledOnce()
    await advance(100)
    expect(playDip).toHaveBeenCalledOnce()
    setHidden(true)
    expect(stopDip).toHaveBeenCalledWith(true)
  })

  it('шорох звучит только на первом мазке после нажатия, не при окунании', async () => {
    const stopStroke = vi.fn()
    const playStroke = vi.fn(() => stopStroke)
    vi.mocked(preparePainterStrokeSound).mockReturnValue(playStroke)
    const scene = await mountPainter()

    await advance(FIRST_PAINT_MS)
    await advance(DRAW_FRAME_MS)
    expect(preparePainterStrokeSound).not.toHaveBeenCalled()
    expect(playStroke).not.toHaveBeenCalled()

    await scene.get('button').trigger('click')
    expect(preparePainterStrokeSound).toHaveBeenCalledOnce()
    await advance(DIP_CONTACT_MS)
    expect(getPhase(scene)).toBe('dip')
    expect(playStroke).not.toHaveBeenCalled()
    await advance(MOTION_END_MS)
    await advance(FIRST_PAINT_MS - 1)
    expect(getPhase(scene)).toBe('rest')
    await advance(1)
    expect(playStroke).not.toHaveBeenCalled()
    await advance(FIRST_DRAW_FRAME_MS)
    expect(scene.find('.nat-painter__arc').exists()).toBe(true)
    expect(playStroke).toHaveBeenCalledExactlyOnceWith(1.23)
    await advance(DRAW_FRAME_MS)
    expect(playStroke).toHaveBeenCalledOnce()

    await advance(MOTION_END_MS)
    await advance(BETWEEN_PAINTS_MS)
    await advance(DRAW_FRAME_MS)
    expect(getPhase(scene)).toBe('draw')
    expect(playStroke).toHaveBeenCalledOnce()
  })

  it('переход в скрытую вкладку до мазка сбрасывает звуковой отклик', async () => {
    const playStroke = vi.fn()
    vi.mocked(preparePainterStrokeSound).mockReturnValue(playStroke)
    const scene = await mountPainter()

    await scene.get('button').trigger('click')
    expect(preparePainterStrokeSound).toHaveBeenCalledOnce()
    setHidden(true)
    setHidden(false)
    await advance(FIRST_PAINT_MS)
    await advance(DRAW_FRAME_MS)

    expect(getPhase(scene)).toBe('draw')
    expect(playStroke).not.toHaveBeenCalled()
  })

  it.each(['hidden', 'offscreen', 'unmount'] as const)('немедленно останавливает начавшийся мазок: %s', async (interruption) => {
    const stopStroke = vi.fn()
    const playStroke = vi.fn(() => stopStroke)
    vi.mocked(preparePainterStrokeSound).mockReturnValue(playStroke)
    const scene = await mountPainter()

    await scene.get('button').trigger('click')
    await advance(MOTION_END_MS)
    await advance(FIRST_PAINT_MS)
    await advance(FIRST_DRAW_FRAME_MS)
    expect(playStroke).toHaveBeenCalledOnce()

    if (interruption === 'hidden') setHidden(true)
    else if (interruption === 'offscreen') setVisible(false)
    else {
      scene.unmount()
      wrapper = undefined
    }
    await nextTick()

    expect(stopStroke).toHaveBeenCalledExactlyOnceWith(true)
    expect(frames.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('не запускает кадры и таймер рисования за экраном или в скрытой вкладке', async () => {
    const scene = await mountPainter()
    expect(vi.getTimerCount()).toBe(1)
    setVisible(false)
    expect(vi.getTimerCount()).toBe(0)
    await advance(MOTION_END_MS)
    expect(getPhase(scene)).toBe('rest')

    setVisible(true)
    await advance(FIRST_PAINT_MS)
    expect(getPhase(scene)).toBe('draw')
    expect(frames.size).toBe(1)

    setHidden(true)
    expect(frames.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    await advance(MOTION_END_MS)
    expect(getPhase(scene)).toBe('rest')

    setHidden(false)
    expect(vi.getTimerCount()).toBe(1)
    scene.unmount()
    wrapper = undefined
    expect(disconnect).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
    expect(frames.size).toBe(0)
    setHidden(true)
    setHidden(false)
    setVisible(false)
    setVisible(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('при сокращении движения оставляет статический рисунок и показывает контакт с краской без анимации', async () => {
    reduceMotion = true
    const scene = await mountPainter()
    expect(scene.find('.nat-painter__arc').exists()).toBe(false)
    await advance(MOTION_END_MS)
    expect(getPhase(scene)).toBe('rest')
    expect(frames.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)

    await scene.get('button').trigger('click')
    expect(preparePainterStrokeSound).not.toHaveBeenCalled()
    expect(scene.find('.nat-painter__arc').exists()).toBe(false)
    expect(brushTip(scene)).toBe(paletteContact(scene, 2))
    expect(hasHappyEyes(scene)).toBe(true)
    expect(frames.size).toBe(0)
    expect(vi.getTimerCount()).toBe(1)
    await advance(NATIVE_JOY_MS)
    expect(hasHappyEyes(scene)).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    await scene.get('button').trigger('click')
    expect(brushTip(scene)).toBe(paletteContact(scene, 0))
    expect(brushPaint(scene)).toMatch(/-blue\)$/)
    expect(hasHappyEyes(scene)).toBe(true)
    reduceMotion = false
    media.dispatchEvent(new Event('change'))
    expect(vi.getTimerCount()).toBe(1)
    await advance(FIRST_PAINT_MS)
    expect(getPhase(scene)).toBe('draw')
    expect(brushPaint(scene)).toMatch(/-blue\)$/)
  })
})
