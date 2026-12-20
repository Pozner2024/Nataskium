import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NatBulb from './NatBulb.vue'
import NatCards from './NatCards.vue'
import NatGear from './NatGear.vue'
import NatLetters from './NatLetters.vue'
import NatMaster from './NatMaster.vue'
import NatSaturn from './NatSaturn.vue'
import NatStudy from './NatStudy.vue'
import { playBulbOffSound, playBulbOnSound, playGearSound, playGreetingSound, playLettersChimeSound, playSaturnChimeSound, playStudyOrbitSound } from '../lib/natSounds'

vi.mock('../lib/natSounds', () => ({
  STUDY_ORBIT_DURATION_S: 1.65,
  playGearSound: vi.fn(),
  playBulbOnSound: vi.fn(),
  playBulbOffSound: vi.fn(),
  playGreetingSound: vi.fn(),
  playLettersChimeSound: vi.fn(),
  playSaturnChimeSound: vi.fn(),
  playStudyOrbitSound: vi.fn(),
}))

let wrapper: VueWrapper

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}

    disconnect() {}
  })
})

afterEach(() => {
  wrapper.unmount()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function press() {
  await wrapper.find('.nat-robot').trigger('click')
}

describe('звуки сцен Ната', () => {
  it.each([
    { scene: NatLetters, sound: playLettersChimeSound },
    { scene: NatMaster, sound: playGearSound },
    { scene: NatSaturn, sound: playSaturnChimeSound },
  ])('звук начинается только по нажатию и не наслаивается', async ({ scene, sound }) => {
    const stop = vi.fn()
    vi.mocked(sound).mockReturnValueOnce(stop)
    wrapper = await mountSuspended(scene)
    expect(sound).not.toHaveBeenCalled()

    await press()
    expect(sound).toHaveBeenCalledOnce()
    await press()
    expect(stop).toHaveBeenCalledWith(false)
    expect(sound).toHaveBeenCalledTimes(2)
  })

  it('сцены не играют звук без нажатия', async () => {
    wrapper = await mountSuspended(NatGear)

    expect(playGearSound).not.toHaveBeenCalled()
  })

  it('шестерёнка по нажатию играет звук шестерёнок', async () => {
    wrapper = await mountSuspended(NatGear)
    await press()

    expect(playGearSound).toHaveBeenCalledOnce()
  })

  it('карточки по нажатию играют приветствие', async () => {
    wrapper = await mountSuspended(NatCards)
    await press()

    expect(playGreetingSound).toHaveBeenCalledOnce()
  })

  describe('лампочка', () => {
    it('при включении играет звук включения', async () => {
      wrapper = await mountSuspended(NatBulb)
      await press()

      expect(wrapper.find('.nat-robot').attributes('aria-pressed')).toBe('true')
      expect(playBulbOnSound).toHaveBeenCalledOnce()
      expect(playBulbOffSound).not.toHaveBeenCalled()
    })

    it('при выключении играет звук выключения', async () => {
      wrapper = await mountSuspended(NatBulb)
      await press()
      await press()

      expect(wrapper.find('.nat-robot').attributes('aria-pressed')).toBe('false')
      expect(playBulbOnSound).toHaveBeenCalledOnce()
      expect(playBulbOffSound).toHaveBeenCalledOnce()
    })
  })

  describe('выпускник (NatStudy)', () => {
    it('не играет звук без нажатия', async () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false }))
      wrapper = await mountSuspended(NatStudy)

      expect(playStudyOrbitSound).not.toHaveBeenCalled()
    })

    it('при prefers-reduced-motion: reduce не запускает орбиту и не играет звук', async () => {
      wrapper = await mountSuspended(NatStudy)
      await press()

      expect(playStudyOrbitSound).not.toHaveBeenCalled()
    })

    it('при reduced-motion: false играет звук орбиты, игнорирует клик во время оборота и чередует направление после завершения', async () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false }))
      const frameQueue: FrameRequestCallback[] = []
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
        frameQueue.push(cb)
        return frameQueue.length
      })

      wrapper = await mountSuspended(NatStudy)
      await press()

      expect(playStudyOrbitSound).toHaveBeenCalledTimes(1)
      expect(playStudyOrbitSound).toHaveBeenLastCalledWith(1)

      await press()
      expect(playStudyOrbitSound).toHaveBeenCalledTimes(1)

      let now = performance.now()
      for (let i = 0; i < 55; i++) {
        now += 40
        frameQueue.shift()?.(now)
      }

      await press()
      expect(playStudyOrbitSound).toHaveBeenCalledTimes(2)
      expect(playStudyOrbitSound).toHaveBeenLastCalledWith(-1)
    })
  })
})
