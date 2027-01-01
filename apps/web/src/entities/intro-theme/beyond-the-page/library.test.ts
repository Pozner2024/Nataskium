import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Art, Letterform } from './art'
import { usedLetters } from './letters'
import { createLibrary } from './library'
import { motion } from './motion'

vi.mock('../stage/device', async (importOriginal) => ({ ...await importOriginal<typeof import('../stage/device')>(), isLightDevice: () => true }))

const SHADERS_MS = 2000
const PROBE_FRAMES = 2
const STEP_SECONDS = 0.05
const shape = { vertices: new Float32Array(18), indices: new Uint16Array(3) }
const art = { pictures: {}, letters: new Map<string, Letterform>(usedLetters.map((char) => [char, { near: shape, far: shape }])) } as Art
let now = 0
const loseContext = vi.fn()

// Видеокарта, которая только запоминает, в каких состояниях её просили рисовать
function createGraphics(frameMs: number, renderer: string, rehearsalMs: number[]) {
  const states = new Set<string>()
  const names = new Map<unknown, string>()
  const switches: Record<string, boolean> = {}
  const chosen: Record<string, string> = {}
  const draws = { count: 0 }
  let created = 0
  // Размеры картинок и буферов: у частей одного кадра они обязаны совпадать, иначе видеокарта от него откажется
  const sizes = new Map<unknown, string>()
  const frames = new Map<unknown, Record<string, unknown>>()
  const bound: Record<string, unknown> = {}
  let reads = 0
  const own: Record<string, unknown> = {
    getParameter: () => renderer,
    getInternalformatParameter: () => [4, 2],
    getProgramParameter: () => true,
    checkFramebufferStatus: () => new Set(Object.values(frames.get(bound.bindFramebuffer) ?? {}).map((part) => sizes.get(part))).size === 1 ? 'FRAMEBUFFER_COMPLETE' : 'FRAMEBUFFER_INCOMPLETE_DIMENSIONS',
    getExtension: (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : {},
    readPixels: () => {
      reads++
      now += reads < PROBE_FRAMES ? SHADERS_MS : rehearsalMs[reads - PROBE_FRAMES - 1] ?? frameMs
    },
  }

  function trackSizes(method: string, args: unknown[]) {
    if (/^bind(Framebuffer|Renderbuffer|Texture)$/.test(method)) bound[method] = args[1]
    if (method === 'texImage2D' && args.length === 9) sizes.set(bound.bindTexture, args.slice(3, 5).join())
    if (method.startsWith('renderbufferStorage')) sizes.set(bound.bindRenderbuffer, args.slice(-2).join())
    if (!/^framebuffer(Texture2D|Renderbuffer)$/.test(method)) return
    const parts = frames.get(bound.bindFramebuffer) ?? {}
    frames.set(bound.bindFramebuffer, { ...parts, [String(args[1])]: args[3] })
  }

  function call(method: string, args: unknown[]) {
    trackSizes(method, args)
    if (method === 'enable' || method === 'disable') switches[String(args[0])] = method === 'enable'
    if (/^(useProgram|bindFramebuffer|depthFunc)$/.test(method)) chosen[method] = args.map((arg) => names.get(arg) ?? String(arg)).join()
    if (method.startsWith('draw') && method !== 'drawBuffers') {
      draws.count++
      states.add(`${chosen.useProgram} холст ${chosen.bindFramebuffer} глубина ${switches.DEPTH_TEST} ${chosen.depthFunc} смешивание ${switches.BLEND}`)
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
  return { gl, states, draws }
}

function createView(context: Record<string, unknown>) {
  const canvas = { width: 0, height: 0, clientWidth: 390, clientHeight: 844, style: {}, getContext: () => context }
  context.canvas = canvas
  return canvas as unknown as HTMLCanvasElement
}

function open(frameMs = 8, renderer = 'Apple GPU', rehearsalMs: number[] = []) {
  const graphics = createGraphics(frameMs, renderer, rehearsalMs)
  return { ...graphics, library: createLibrary(createView(graphics.gl), art) }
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

describe('«За пределами страницы»: подготовка сцены', () => {
  it('быстрая видеокарта: долгая сборка шейдеров показу не мешает', () => {
    expect(open().library).not.toBeNull()
    expect(loseContext).not.toHaveBeenCalled()
  })

  it.each([
    ['маленький кадр рисуется долго', 400, []],
    ['репетиция дольше предела', 8, [1600, 1500]],
  ])('%s: сцены нет, видеокарта свободна', (_, frameMs, rehearsalMs) => {
    expect(open(frameMs, 'Apple GPU', rehearsalMs).library).toBeNull()
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('отрисовка процессором: сцена не начинается', () => {
    const { library, draws } = open(8, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')
    expect(library).toBeNull()
    expect(draws.count).toBe(0)
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('на слабом GPU репетиция сразу рисуется в режиме показа (0.75)', () => {
    const { library } = open(8, 'Adreno (TM) 610')
    const { view } = library!
    expect((view.width * view.height) / (960 * 480)).toBeCloseTo(0.75 ** 2, 2)
  })

  it('репетиция встречает все состояния видеокарты, которые будут в показе', () => {
    const { library, states } = open()
    const rehearsed = new Set(states)
    states.clear()
    library!.resize(390, 844, 1)
    for (let seconds = 0; seconds < motion.duration; seconds += STEP_SECONDS) library!.draw(seconds)
    expect(states.size).toBeGreaterThan(5)
    expect([...states].filter((state) => !rehearsed.has(state))).toEqual([])
  })
})

describe('«За пределами страницы»: показ', () => {
  it('на телефоне картинка не больше отведённого числа точек', () => {
    const { library } = open()
    library!.resize(390, 844, 1)
    library!.draw(5)
    expect(library!.view.width * library!.view.height).toBeLessThanOrEqual(1120 * 630 * 1.01)
    library!.resize(390, 844, 0.5, false)
    library!.draw(5)
    expect(library!.view.width * library!.view.height).toBeLessThanOrEqual(1120 * 630 * 0.26)
  })

  it.each([
    ['телефон стоя', 390, 844, 960 * 480],
    ['телефон на боку', 844, 390, 960 * 480],
    ['ноутбук с невысоким окном', 1366, 650, 1120 * 630],
  ])('%s: число точек', (_, width, height, pixels) => {
    const { library } = open()
    library!.resize(width, height, 1)
    library!.draw(5)
    const { view } = library!
    expect((view.width * view.height) / pixels).toBeCloseTo(1, 2)
  })

  it('освобождается один раз и больше не рисует', () => {
    const { library, draws } = open()
    library!.dispose()
    library!.dispose()
    draws.count = 0
    library!.draw(1)
    expect(draws.count).toBe(0)
    expect(loseContext).toHaveBeenCalledOnce()
  })
})
