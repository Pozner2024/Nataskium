import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type NatSounds = typeof import('./natSounds')

const SOUNDS = ['playGearSound', 'playBulbOnSound', 'playBulbOffSound', 'playGreetingSound', 'playStudyOrbitSound'] as const
const SAMPLE_RATE = 48000
const CURRENT_TIME_S = 2

let createdContexts: FakeAudioContext[]
let contextState: AudioContextState
let scheduledNodes: FakeScheduledNode[]
let oscillators: FakeOscillator[]
let gains: FakeNode[]

class FakeParam {
  value = 0

  setValueAtTime = vi.fn()

  exponentialRampToValueAtTime() {}

  linearRampToValueAtTime = vi.fn<(value: number, time: number) => void>()

  setTargetAtTime = vi.fn()

  cancelScheduledValues = vi.fn()
}

class FakeNode {
  type = ''
  buffer: unknown = null
  gain = new FakeParam()
  frequency = new FakeParam()
  Q = new FakeParam()
  disconnect = vi.fn()

  connect<T>(target: T) {
    return target
  }
}

class FakeScheduledNode extends FakeNode {
  startTime: number | null = null
  stopTime: number | null = null
  onended: (() => void) | null = null

  constructor() {
    super()
    scheduledNodes.push(this)
  }

  start(time: number) {
    this.startTime = time
  }

  stop(time: number) {
    this.stopTime = time
  }
}

class FakeOscillator extends FakeScheduledNode {
  constructor() {
    super()
    oscillators.push(this)
  }

  get frequencyHz() {
    return this.frequency.value
  }
}

class FakeAudioContext {
  state = contextState
  currentTime = CURRENT_TIME_S
  sampleRate = SAMPLE_RATE
  destination = new FakeNode()
  resume = vi.fn(async () => {})

  constructor() {
    createdContexts.push(this)
  }

  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }

  createGain() {
    const node = new FakeNode()
    gains.push(node)
    return node
  }

  createBiquadFilter() {
    return new FakeNode()
  }

  createOscillator() {
    return new FakeOscillator()
  }

  createBufferSource() {
    return new FakeScheduledNode()
  }
}

function stubAudioApis() {
  vi.stubGlobal('window', { AudioContext: FakeAudioContext })
  vi.stubGlobal('AudioContext', FakeAudioContext)
}

// Контекст кэшируется в модуле, поэтому каждый тест берёт свежую копию модуля
async function loadSounds(): Promise<NatSounds> {
  vi.resetModules()
  return import('./natSounds')
}

beforeEach(() => {
  createdContexts = []
  contextState = 'running'
  scheduledNodes = []
  oscillators = []
  gains = []
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('natSounds', () => {
  describe('без Web Audio', () => {
    it.each(SOUNDS)('%s на сервере (нет window) ничего не делает и не бросает', async name => {
      const sounds = await loadSounds()

      expect(() => sounds[name]()).not.toThrow()
    })

    it.each(SOUNDS)('%s в браузере без AudioContext ничего не делает и не бросает', async name => {
      vi.stubGlobal('window', {})
      const sounds = await loadSounds()

      expect(() => sounds[name]()).not.toThrow()
    })

    it('оставляет новые сцены без звука, если нет AudioContext', async () => {
      vi.stubGlobal('window', {})
      const sounds = await loadSounds()

      expect(sounds.playSaturnChimeSound()).toBeUndefined()
      expect(sounds.playAtomSparkSound()).toBeUndefined()
      expect(sounds.playLettersChimeSound()).toBeUndefined()
      expect(sounds.preparePainterDipSound()).toBeUndefined()
    })

    it('не бросает, если конструктор AudioContext отклоняет создание контекста', async () => {
      function ThrowingAudioContext() {
        throw new Error('AudioContext blocked')
      }
      vi.stubGlobal('window', { AudioContext: ThrowingAudioContext })
      const sounds = await loadSounds()

      for (const name of SOUNDS) expect(() => sounds[name]()).not.toThrow()
      expect(sounds.playCodePulseSound()).toBeUndefined()
      expect(sounds.playPuzzleSound([0, 0.1])).toBeUndefined()
      expect(sounds.playKaleidoscopeSound(0.2)).toBeUndefined()
      expect(sounds.playExplorerSound('atom', 0.2)).toBeUndefined()
    })
  })

  describe('с Web Audio', () => {
    beforeEach(stubAudioApis)

    it('не создаёт AudioContext при загрузке модуля', async () => {
      await loadSounds()

      expect(createdContexts).toHaveLength(0)
    })

    it('создаёт один общий AudioContext на все звуки', async () => {
      const sounds = await loadSounds()

      for (const name of SOUNDS) sounds[name]()
      sounds.playGearSound()

      expect(createdContexts).toHaveLength(1)
    })

    it('возобновляет приостановленный контекст', async () => {
      contextState = 'suspended'
      const sounds = await loadSounds()

      sounds.playGreetingSound()

      expect(createdContexts[0]?.resume).toHaveBeenCalledOnce()
    })

    it('не возобновляет уже работающий контекст', async () => {
      const sounds = await loadSounds()

      sounds.playGreetingSound()

      expect(createdContexts[0]?.resume).not.toHaveBeenCalled()
    })

    it.each(SOUNDS)('%s запускает все созданные узлы не раньше текущего времени', async name => {
      const sounds = await loadSounds()

      sounds[name]()

      expect(scheduledNodes.length).toBeGreaterThan(0)
      for (const node of scheduledNodes) {
        expect(node.startTime).toBeGreaterThanOrEqual(CURRENT_TIME_S)
      }
    })

    it.each(SOUNDS)('%s останавливает каждый генератор тона после его запуска', async name => {
      const sounds = await loadSounds()

      sounds[name]()

      expect(oscillators.length).toBeGreaterThan(0)
      for (const oscillator of oscillators) {
        expect(oscillator.stopTime).toBeGreaterThan(oscillator.startTime ?? Infinity)
      }
    })

    it('разблокирует звук кисти без запуска и не ждёт разрешения браузера после начала мазка', async () => {
      contextState = 'suspended'
      const sounds = await loadSounds()

      const playStroke = sounds.preparePainterStrokeSound()
      expect(createdContexts[0]?.resume).toHaveBeenCalledOnce()
      expect(scheduledNodes).toHaveLength(0)
      expect(playStroke?.(1.22)).toBeUndefined()
      expect(scheduledNodes).toHaveLength(0)

      createdContexts[0]!.state = 'running'
      expect(playStroke?.(0.01)).toBeUndefined()
      const stopStroke = playStroke?.(1.22)
      expect(stopStroke).toEqual(expect.any(Function))
      expect(scheduledNodes).toHaveLength(1)
      expect(oscillators).toHaveLength(0)
      expect(scheduledNodes[0]).toMatchObject({ startTime: CURRENT_TIME_S, stopTime: CURRENT_TIME_S + 1.22 })

      const pausedAt = CURRENT_TIME_S + 0.3
      createdContexts[0]!.currentTime = pausedAt
      stopStroke?.(true)
      expect(scheduledNodes[0]?.stopTime).toBe(pausedAt)
    })

    it('для цифровой волны играет две восходящие ноты и возвращает возможность их остановить', async () => {
      const sounds = await loadSounds()
      const stopPulse = sounds.playCodePulseSound()

      expect(oscillators).toHaveLength(2)
      expect(oscillators[0]?.frequencyHz).toBeLessThan(oscillators[1]!.frequencyHz)
      expect(oscillators[0]?.startTime).toBe(CURRENT_TIME_S)
      expect(oscillators[1]?.stopTime).toBeLessThan(CURRENT_TIME_S + 0.3)
      expect(stopPulse).toEqual(expect.any(Function))
      expect(() => stopPulse?.()).not.toThrow()
    })

    it('останавливает и отключает узлы калейдоскопа при отмене и завершении', async () => {
      const sounds = await loadSounds()
      const stopGlass = sounds.playKaleidoscopeSound(0.2)

      expect(oscillators).toHaveLength(2)
      const cancelledAt = CURRENT_TIME_S + 0.05
      createdContexts[0]!.currentTime = cancelledAt
      stopGlass?.(true)
      expect(oscillators.every(osc => osc.stopTime === cancelledAt)).toBe(true)

      const master = gains[0]!
      expect(master.disconnect).not.toHaveBeenCalled()
      for (const osc of oscillators) osc.onended?.()
      expect(oscillators.every(osc => osc.disconnect.mock.calls.length === 1)).toBe(true)
      expect(master.disconnect).toHaveBeenCalledOnce()
    })

    it('играет один мягкий аккорд Сатурна тремя одновременными голосами, которые можно остановить', async () => {
      const sounds = await loadSounds()
      const stopChime = sounds.playSaturnChimeSound()

      expect(oscillators.map(oscillator => oscillator.frequencyHz)).toEqual([392, 587.33, 1174.66])
      expect(scheduledNodes).toEqual(oscillators)
      expect(oscillators.every(oscillator => oscillator.startTime === CURRENT_TIME_S)).toBe(true)
      expect(Math.max(...oscillators.map(oscillator => oscillator.stopTime!))).toBeCloseTo(CURRENT_TIME_S + 0.56)

      const interruptedAt = CURRENT_TIME_S + 0.12
      createdContexts[0]!.currentTime = interruptedAt
      stopChime?.()
      expect(gains[0]?.gain.setTargetAtTime).toHaveBeenCalledWith(0, interruptedAt, 0.008)
      expect(oscillators.every(oscillator => oscillator.stopTime! <= interruptedAt + 0.024)).toBe(true)
    })

    it('звон Атома короткий и использует два одновременно звучащих высоких частичных тона', async () => {
      const sounds = await loadSounds()
      const stopSpark = sounds.playAtomSparkSound()

      expect(oscillators.map(oscillator => oscillator.frequencyHz)).toEqual([987.77, 2260])
      expect(scheduledNodes).toEqual(oscillators)
      expect(oscillators.map(oscillator => oscillator.startTime)).toEqual([CURRENT_TIME_S, CURRENT_TIME_S])
      expect(oscillators.map(oscillator => oscillator.stopTime)).toEqual([CURRENT_TIME_S + 0.24, CURRENT_TIME_S + 0.09])

      const hiddenAt = CURRENT_TIME_S + 0.04
      createdContexts[0]!.currentTime = hiddenAt
      stopSpark?.(true)
      expect(oscillators.map(oscillator => oscillator.stopTime)).toEqual([hiddenAt, hiddenAt])
    })

    it('готовит звук погружения без звука на клик и играет мягкий всплеск без низкого тона только при касании', async () => {
      contextState = 'suspended'
      const sounds = await loadSounds()
      const playDip = sounds.preparePainterDipSound()

      expect(createdContexts[0]?.resume).toHaveBeenCalledOnce()
      expect(playDip?.()).toBeUndefined()
      expect(scheduledNodes).toHaveLength(0)

      const contactAt = CURRENT_TIME_S + 0.45
      const ctx = createdContexts[0]!
      ctx.state = 'running'
      ctx.currentTime = contactAt
      const cancel = playDip?.()

      expect(ctx.resume).toHaveBeenCalledOnce()
      expect(scheduledNodes).toHaveLength(1)
      expect(oscillators).toHaveLength(0)
      expect(scheduledNodes[0]).toMatchObject({ startTime: contactAt, stopTime: contactAt + 0.12 })
      expect(gains[1]?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.075, contactAt + 0.018)

      ctx.currentTime = contactAt + 0.05
      cancel?.(true)
      expect(scheduledNodes[0]?.stopTime).toBe(ctx.currentTime)
    })

    it('играет две мягкие ноты по очереди без шороха и отменяет ещё не начавшуюся ноту', async () => {
      const sounds = await loadSounds()
      const stopChime = sounds.playLettersChimeSound()

      expect(scheduledNodes).toEqual(oscillators)
      expect(oscillators.map(note => note.type)).toEqual(['sine', 'sine'])
      expect(oscillators.map(note => note.frequencyHz)).toEqual([523.25, 659.25])
      expect(oscillators.map(note => note.startTime)).toEqual([CURRENT_TIME_S, CURRENT_TIME_S + 0.1])
      expect(oscillators.map(note => note.stopTime)).toEqual([CURRENT_TIME_S + 0.16, CURRENT_TIME_S + 0.1 + 0.24])

      const pausedAt = CURRENT_TIME_S + 0.05
      createdContexts[0]!.currentTime = pausedAt
      stopChime?.(true)
      expect(oscillators.map(note => note.stopTime)).toEqual([pausedAt, pausedAt])
    })

    it('сохраняет прежний треск шестерёнки, но позволяет остановить его при уходе со сцены', async () => {
      const sounds = await loadSounds()
      const stopGear = sounds.playGearSound()

      expect(oscillators).toHaveLength(1)
      expect(oscillators[0]?.type).toBe('sawtooth')
      expect(oscillators[0]?.stopTime).toBeCloseTo(CURRENT_TIME_S + 0.8)
      expect(scheduledNodes.length).toBeGreaterThan(1)

      const pausedAt = CURRENT_TIME_S + 0.2
      createdContexts[0]!.currentTime = pausedAt
      stopGear?.()
      expect(gains[0]?.gain.setTargetAtTime).toHaveBeenCalledWith(0, pausedAt, 0.008)
      stopGear?.(true)
      expect(gains[0]?.gain.cancelScheduledValues).toHaveBeenCalledWith(pausedAt)
      expect(gains[0]?.gain.setValueAtTime).toHaveBeenCalledWith(0, pausedAt)
    })

    describe('playStudyOrbitSound', () => {
      it('останавливает буферный звук «вжуха» и играет 4 ноты по возрастанию при direction = 1', async () => {
        const sounds = await loadSounds()

        sounds.playStudyOrbitSound(1)

        const whoosh = scheduledNodes[0]
        expect(whoosh?.stopTime).toBeGreaterThan(whoosh?.startTime ?? Infinity)
        expect(oscillators).toHaveLength(4)
        const frequencies = oscillators.map(osc => osc.frequencyHz)
        for (let i = 0; i < frequencies.length - 1; i++) {
          expect(frequencies[i]).toBeLessThan(frequencies[i + 1]!)
        }
      })

      it('инвертирует порядок нот при direction = -1', async () => {
        const sounds = await loadSounds()

        sounds.playStudyOrbitSound(1)
        const forward = oscillators.map(osc => osc.frequencyHz)

        oscillators = []
        sounds.playStudyOrbitSound(-1)
        const backward = oscillators.map(osc => osc.frequencyHz)

        expect(backward).toEqual([...forward].reverse())
      })
    })
  })
})
