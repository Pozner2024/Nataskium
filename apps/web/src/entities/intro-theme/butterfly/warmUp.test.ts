import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Art } from './art'
import { createFilm } from './film'
import { motion } from './motion'
import type { Room } from './room'

vi.mock('../stage/device', async (importOriginal) => ({ ...await importOriginal<typeof import('../stage/device')>(), isLightDevice: () => true }))
vi.mock('./ink', () => ({ createIllustration: () => ({ draw: vi.fn(), nib: () => [0, 0] }) }))
vi.mock('./pencil', () => ({ createPencil: () => ({ fit: vi.fn(), draw: vi.fn(), dispose: vi.fn() }) }))

const STEP_SECONDS = 0.05
const LIMITS = { lo: [-50, -50, -50], hi: [50, 50, 50] }
const room: Room = {
  vertices: new Float32Array(9),
  indices: new Uint32Array(12),
  groups: [
    { ...LIMITS, kind: 'solid', start: 0, end: 3 },
    { ...LIMITS, kind: 'flowers', start: 3, end: 6 },
    { ...LIMITS, kind: 'glass', start: 6, end: 9 },
    { lo: [-1.4, 0.81, -0.2], hi: [-0.9, 0.82, 0.2], kind: 'paper', start: 9, end: 12 },
  ],
}

// Видеокарта, которая только запоминает, в каких состояниях её просили рисовать
function createRecorder(renderer = 'Apple GPU') {
  const states = new Set<string>()
  const names = new Map<unknown, string>()
  const switches: Record<string, boolean> = {}
  const chosen: Record<string, string> = {}
  let created = 0
  const lensCalls = { probe: 0, allocate: 0 }
  const nameOf = (value: unknown) => names.get(value) ?? String(value)
  const answers: Record<string, unknown> = {
    getParameter: renderer,
    getInternalformatParameter: [2, 4],
    getProgramParameter: true,
    checkFramebufferStatus: 'FRAMEBUFFER_COMPLETE',
    getExtension: null,
  }

  function call(method: string, args: unknown[]): unknown {
    if (method === 'getInternalformatParameter') lensCalls.probe++
    if (method === 'renderbufferStorageMultisample') lensCalls.allocate++
    if (method === 'enable' || method === 'disable') switches[String(args[0])] = method === 'enable'
    if (/^(useProgram|bindVertexArray|bindFramebuffer|blendEquation|blendFunc)/.test(method)) {
      chosen[method.replace('Separate', '')] = args.map(nameOf).join()
    }
    if (method === 'drawElements' || method === 'drawArrays') {
      const blend = switches.BLEND ? `${chosen.blendFunc} ${chosen.blendEquation}` : 'нет'
      states.add(`${chosen.useProgram} ${chosen.bindVertexArray} холст ${chosen.bindFramebuffer} смешивание ${blend} глубина ${switches.DEPTH_TEST}`)
    }
    if (!method.startsWith('create')) return method in answers ? answers[method] : undefined
    const resource = {}
    names.set(resource, `${method.slice(6)}${++created}`)
    return resource
  }

  const gl = new Proxy({} as Record<string, unknown>, {
    get(own, name: string) {
      if (name in own) return own[name]
      if (/^[A-Z\d_]+$/.test(name)) return name
      return (...args: unknown[]) => call(name, args)
    },
  })
  return { gl, states, lensCalls }
}

function createCanvas(context: Record<string, unknown>) {
  const canvas = { width: 0, height: 0, clientWidth: 390, clientHeight: 844, style: {}, getContext: () => context }
  context.canvas = canvas
  return canvas as unknown as HTMLCanvasElement
}

beforeEach(() => { vi.stubGlobal('window', { devicePixelRatio: 3 }) })
afterEach(() => { vi.unstubAllGlobals() })

it('слабая видеокарта не выделяет буферы размытия, быстрая сохраняет их', () => {
  const pencil = { save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn() }
  const weak = createRecorder('Adreno (TM) 510')
  const full = createRecorder()
  for (const { gl } of [weak, full]) {
    const film = createFilm(createCanvas(gl), createCanvas(pencil), room, {} as Art)!
    film.resize(390, 844, 1)
    film.draw(4.9)
    film.dispose()
  }
  expect(weak.lensCalls).toEqual({ probe: 0, allocate: 0 })
  expect(full.lensCalls.probe).toBe(2)
  expect(full.lensCalls.allocate).toBeGreaterThan(0)
})

it('прогрев встречает все состояния видеокарты, которые будут в показе', () => {
  const { gl, states } = createRecorder()
  const pencil = { save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn() }
  const film = createFilm(createCanvas(gl), createCanvas(pencil), room, {} as Art)!
  const warmed = new Set(states)
  states.clear()
  film.resize(390, 844, 1)
  for (let seconds = 0; seconds < motion.duration; seconds += STEP_SECONDS) film.draw(seconds)
  expect(states.size).toBeGreaterThan(5)
  expect([...states].filter((state) => !warmed.has(state))).toEqual([])
})
