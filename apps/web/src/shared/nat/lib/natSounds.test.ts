import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type NatSounds = typeof import('./natSounds')

const SOUNDS = ['playGearSound', 'playBulbOnSound', 'playBulbOffSound', 'playGreetingSound', 'playStudyOrbitSound'] as const
const SAMPLE_RATE = 48000
const CURRENT_TIME_S = 2

let createdContexts: FakeAudioContext[]
let contextState: AudioContextState
let scheduledNodes: FakeScheduledNode[]
let oscillators: FakeOscillator[]

class FakeParam {
  value = 0

  setValueAtTime() {}

  exponentialRampToValueAtTime() {}
}

class FakeNode {
  type = ''
  buffer: unknown = null
  gain = new FakeParam()
  frequency = new FakeParam()
  Q = new FakeParam()

  connect<T>(target: T) {
    return target
  }
}

class FakeScheduledNode extends FakeNode {
  startTime: number | null = null
  stopTime: number | null = null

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
    return new FakeNode()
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
