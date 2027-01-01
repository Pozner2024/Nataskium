import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Art } from './art'
import { createFilm } from './film'
import { motion } from './motion'
import type { Room } from './room'

const { flight, createFlight, disposePencil } = vi.hoisted(() => {
  const flight = { render: vi.fn(), land: vi.fn(), dispose: vi.fn() }
  return { flight, createFlight: vi.fn(() => flight), disposePencil: vi.fn() }
})
vi.mock('./flight', () => ({ createFlight, FULL_REVEAL: 382 }))
vi.mock('../stage/device', async (importOriginal) => ({ ...await importOriginal<typeof import('../stage/device')>(), isLightDevice: () => false }))
vi.mock('./ink', () => ({ createIllustration: () => ({ draw: vi.fn(), nib: () => [0, 0] }) }))
vi.mock('./pencil', () => ({ createPencil: () => ({ fit: vi.fn(), draw: vi.fn(), dispose: disposePencil }) }))

const SHADERS_MS = 3000
const PROBE_FRAMES = 3
const loseContext = vi.fn()
let now = 0

function createCanvas(context: object) {
  const canvas = { width: 0, height: 0, clientWidth: 640, clientHeight: 360, style: {}, getContext: () => context }
  Object.assign(context, { canvas })
  return canvas as unknown as HTMLCanvasElement
}

// Видеокарта рисует кадр, пока его не попросят прочитать; в первых двух она ещё собирает шейдеры, после пробы идёт репетиция
function film(frameMs: number, renderer = 'Apple GPU', rehearsalMs: number[] = []) {
  const readPixels = vi.fn(() => {
    const frame = readPixels.mock.calls.length
    now += frame < PROBE_FRAMES ? SHADERS_MS : rehearsalMs[frame - PROBE_FRAMES - 1] ?? frameMs
  })
  const getExtension = (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : null
  return createFilm(createCanvas({ readPixels, getExtension, getParameter: () => renderer }), createCanvas({ save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn() }), {} as Room, {} as Art)
}

beforeEach(() => {
  now = 0
  vi.clearAllMocks()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('window', { devicePixelRatio: 1 })
})
afterEach(() => vi.unstubAllGlobals())

describe('проба видеокарты', () => {
  it('быстрая видеокарта: долгая сборка шейдеров показу не мешает', () => {
    expect(film(8)).not.toBeNull()
    expect(flight.dispose).not.toHaveBeenCalled()
  })

  it('слабая видеокарта не создаёт размытие и не включает его в пробе или репетиции', () => {
    expect(film(8, 'Adreno (TM) 510')).not.toBeNull()
    expect(createFlight).toHaveBeenCalledExactlyOnceWith(expect.anything(), {}, {}, false, false)
    expect(flight.render.mock.calls.every(([shot]) => shot.hasBlur === false)).toBe(true)
  })

  it('после пробы репетирует кадры показа в полном размере, а показ начинается с первого кадра', () => {
    const ready = film(8)!
    const rehearsed = flight.render.mock.calls.map(([shot]) => shot).filter(({ width }) => width === 640)
    expect(rehearsed.map(({ playbackTime }) => playbackTime)).toEqual([2.02, 2.75, 3.65, 4.6, 6.3])
    flight.render.mockClear()
    ready.resize(640, 360, 1)
    ready.draw(0)
    expect(flight.render.mock.lastCall![0]).toMatchObject({ time: 0, reveal: 0 })
  })

  it('медленная видеокарта: сцены нет, память освобождена, репетиции в полном размере не было', () => {
    expect(film(400)).toBeNull()
    expect(flight.render).toHaveBeenCalledTimes(3)
    expect(flight.dispose).toHaveBeenCalledOnce()
  })

  it('репетиция уложилась в предел, хотя шейдеры ещё собирались: показ будет', () => {
    expect(film(8, 'Apple GPU', [1500, 1000, 400])).not.toBeNull()
    expect(flight.dispose).not.toHaveBeenCalled()
  })

  it('репетиция дольше предела: дальше не рисуем, сцены нет, всё освобождено', () => {
    expect(film(8, 'Apple GPU', [1600, 1500])).toBeNull()
    expect(flight.render).toHaveBeenCalledTimes(PROBE_FRAMES + 2)
    expect(flight.dispose).toHaveBeenCalledOnce()
    expect(disposePencil).toHaveBeenCalledOnce()
  })

  it('ошибка в репетиции: уходит наружу, всё освобождено', () => {
    for (let i = 0; i < PROBE_FRAMES; i++) flight.render.mockImplementationOnce(() => {})
    flight.render.mockImplementationOnce(() => { throw new Error('нет памяти') })
    expect(() => film(8)).toThrow('нет памяти')
    expect(flight.dispose).toHaveBeenCalledOnce()
    expect(disposePencil).toHaveBeenCalledOnce()
  })

  it.each([
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'llvmpipe (LLVM 17.0.6, 256 bits)',
  ])('видеокарты нет — тяжёлая работа не начинается: %s', (renderer) => {
    expect(film(8, renderer)).toBeNull()
    expect(createFlight).not.toHaveBeenCalled()
    expect(loseContext).toHaveBeenCalledOnce()
  })
})

describe('страница книги', () => {
  function readyFilm() {
    const ready = film(8)!
    ready.resize(640, 360, 1)
    flight.render.mockClear()
    return ready
  }

  it('снятая заранее, не мешает показу: полёт цел, первый кадр рисуется заново', () => {
    const ready = readyFilm()
    ready.draw(0)
    ready.drawPage(4095)
    ready.drawPage(0)
    expect(flight.land).not.toHaveBeenCalled()
    flight.render.mockClear()
    ready.draw(0)
    expect(flight.render).toHaveBeenCalledOnce()
    expect(flight.render.mock.lastCall![0]).toMatchObject({ time: 0, reveal: 0 })
  })

  it('посадка освобождает полёт один раз и ничего не рисует, дальше видна страница', () => {
    const ready = readyFilm()
    ready.land()
    ready.land()
    expect(flight.land).toHaveBeenCalledOnce()
    expect(flight.render).not.toHaveBeenCalled()
    ready.draw(3)
    expect(flight.render.mock.lastCall![0]).toMatchObject({ playbackTime: motion.duration, mask: 0 })
  })
})
