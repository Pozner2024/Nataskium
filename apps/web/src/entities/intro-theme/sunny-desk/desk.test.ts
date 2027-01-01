import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Art } from './art'
import { createDesk } from './desk'
import type { Mesh } from './geometry'
import { motion } from './motion'

const { disposeSteam } = vi.hoisted(() => ({ disposeSteam: vi.fn() }))
vi.mock('../stage/device', async (importOriginal) => ({ ...await importOriginal<typeof import('../stage/device')>(), isLightDevice: () => true }))
vi.mock('./artwork', () => ({ createAtlas: () => ({}), createWallpaper: () => ({}) }))
vi.mock('./steam', () => ({ createSteam: () => ({ draw: vi.fn(), dispose: disposeSteam }) }))

const SHADERS_MS = 2000
const PROBE_FRAMES = 2
const STEP_SECONDS = 0.05
const NAMES = ['desk', 'plant', 'base', 'lid', 'mouse', 'book0', 'book1', 'book2', 'coaster', 'mug'] as const
const mesh: Mesh = {
  vertices: new Float32Array(12),
  indices: new Uint32Array(NAMES.length * 3),
  groups: NAMES.map((name, i) => ({ name, start: i * 3, end: i * 3 + 3 })),
}
let now = 0
const loseContext = vi.fn()

// Видеокарта, которая только запоминает, в каких состояниях её просили рисовать
function createGraphics(frameMs: number, renderer: string, rehearsalMs: number[]) {
  const states = new Set<string>()
  const names = new Map<unknown, string>()
  const switches: Record<string, boolean> = {}
  const chosen: Record<string, string> = {}
  const draws = { count: 0 }
  const blits = { count: 0 }
  const sources: string[] = []
  let created = 0
  let reads = 0
  const own: Record<string, unknown> = {
    shaderSource: (_shader: unknown, source: string) => sources.push(source),
    blitFramebuffer: () => { blits.count++ },
    getParameter: () => renderer,
    getInternalformatParameter: () => [2, 4],
    getProgramParameter: () => true,
    checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
    getExtension: (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : null,
    readPixels: () => {
      reads++
      now += reads < PROBE_FRAMES ? SHADERS_MS : rehearsalMs[reads - PROBE_FRAMES - 1] ?? frameMs
    },
  }

  function call(method: string, args: unknown[]) {
    if (method === 'enable' || method === 'disable') switches[String(args[0])] = method === 'enable'
    if (/^(useProgram|bindFramebuffer|depthFunc)$/.test(method)) chosen[method] = args.map((arg) => names.get(arg) ?? String(arg)).join()
    if (method === 'drawElements' || method === 'drawArrays') {
      draws.count++
      states.add(`${chosen.useProgram} холст ${chosen.bindFramebuffer} глубина ${switches.DEPTH_TEST} ${chosen.depthFunc}`)
    }
    if (!method.startsWith('create')) return undefined
    const resource = {}
    names.set(resource, `${method.slice(6)}${++created}`)
    return resource
  }

  const gl = new Proxy(own, {
    get(it, name: string) {
      if (name in it) return it[name]
      if (/^[A-Z\d_]+$/.test(name)) return name
      return (...args: unknown[]) => call(name, args)
    },
  })
  return { gl, states, draws, blits, sources }
}

function createView(context: Record<string, unknown>) {
  const canvas = { width: 0, height: 0, clientWidth: 390, clientHeight: 844, style: {}, getContext: () => context }
  context.canvas = canvas
  return canvas as unknown as HTMLCanvasElement
}

function open(frameMs = 8, renderer = 'Apple GPU', rehearsalMs: number[] = []) {
  const graphics = createGraphics(frameMs, renderer, rehearsalMs)
  return { ...graphics, desk: createDesk(createView(graphics.gl), createView({}), mesh, {} as Art) }
}

beforeEach(() => {
  now = 0
  vi.clearAllMocks()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('window', { devicePixelRatio: 3 })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('«Солнечный стол»: подготовка сцены', () => {
  it('быстрая видеокарта: долгая сборка шейдеров показу не мешает', () => {
    expect(open().desk).not.toBeNull()
    expect(loseContext).not.toHaveBeenCalled()
  })

  it.each([
    ['маленький кадр рисуется долго', 400, []],
    ['репетиция дольше предела', 8, [1600, 1500]],
  ])('%s: сцены нет, видеокарта свободна', (_, frameMs, rehearsalMs) => {
    expect(open(frameMs, 'Apple GPU', rehearsalMs).desk).toBeNull()
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('отрисовка процессором: сцена не начинается', () => {
    const { desk, draws } = open(8, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')
    expect(desk).toBeNull()
    expect(draws.count).toBe(0)
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('репетиция встречает все состояния видеокарты, которые будут в показе', () => {
    const { desk, states } = open()
    const rehearsed = new Set(states)
    states.clear()
    desk!.resize(390, 844, 1)
    for (let seconds = 0; seconds < motion.duration; seconds += STEP_SECONDS) desk!.draw(seconds)
    expect(states.size).toBeGreaterThan(5)
    expect([...states].filter((state) => !rehearsed.has(state))).toEqual([])
  })
})

describe('«Солнечный стол»: показ', () => {
  it('слабая видеокарта не собирает размытие, но сохраняет сглаживание и виньетку', () => {
    const { desk, sources, blits } = open(8, 'Adreno (TM) 610')
    expect(sources.some((source) => source.includes('#define NO_BLUR'))).toBe(true)
    desk!.resize(390, 844, 0.75, false)
    blits.count = 0
    desk!.draw(5)
    expect(blits.count).toBe(1)
    blits.count = 0
    desk!.draw(10.55)
    expect(blits.count).toBe(2)
    desk!.dispose()
  })

  it('обычная видеокарта сохраняет размытие даже после угасания виньетки', () => {
    const { desk, sources, blits } = open()
    expect(sources.some((source) => source.includes('#define NO_BLUR'))).toBe(false)
    desk!.resize(390, 844, 1, true)
    blits.count = 0
    desk!.draw(10.55)
    expect(blits.count).toBe(1)
    desk!.dispose()
  })

  it('последний кадр рисуется один раз в полном размере, пока размер не изменится', () => {
    const { desk, draws } = open()
    desk!.resize(390, 844, 1)
    desk!.draw(5)
    expect(desk!.view.width * desk!.view.height).toBeLessThanOrEqual(1280 * 720 * 1.01)
    desk!.draw(motion.stillFrom)
    expect([desk!.view.width, desk!.view.height]).toEqual([739, 1600])
    draws.count = 0
    desk!.draw(motion.duration)
    expect(draws.count).toBe(0)
    desk!.resize(844, 390, 1)
    desk!.draw(motion.duration)
    expect(draws.count).toBe(1)
  })

  it('освобождается один раз и больше не рисует', () => {
    const { desk, draws } = open()
    desk!.dispose()
    desk!.dispose()
    draws.count = 0
    desk!.draw(1)
    expect(draws.count).toBe(0)
    expect(loseContext).toHaveBeenCalledOnce()
    expect(disposeSteam).toHaveBeenCalledOnce()
  })
})
