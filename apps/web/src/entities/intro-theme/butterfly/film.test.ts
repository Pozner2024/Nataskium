import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Art } from './art'
import { createFilm } from './film'
import type { Room } from './room'

const { flight, createFlight } = vi.hoisted(() => {
  const flight = { render: vi.fn(), land: vi.fn(), dispose: vi.fn() }
  return { flight, createFlight: vi.fn(() => flight) }
})
vi.mock('./flight', () => ({ createFlight, FULL_REVEAL: 382 }))
vi.mock('./device', async (importOriginal) => ({ ...await importOriginal<typeof import('./device')>(), isLightDevice: () => false }))
vi.mock('./ink', () => ({ createIllustration: vi.fn() }))
vi.mock('./pencil', () => ({ createPencil: vi.fn() }))

const SHADERS_MS = 3000
const loseContext = vi.fn()
let now = 0

function createCanvas(context: object) {
  const canvas = { width: 0, height: 0, getContext: () => context }
  Object.assign(context, { canvas })
  return canvas as unknown as HTMLCanvasElement
}

// Видеокарта рисует кадр, пока его не попросят прочитать; в первом она ещё собирает шейдеры
function film(frameMs: number, renderer = 'Apple GPU') {
  const readPixels = vi.fn(() => { now += readPixels.mock.calls.length === 1 ? SHADERS_MS : frameMs })
  const getExtension = (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : null
  return createFilm(createCanvas({ readPixels, getExtension, getParameter: () => renderer }), createCanvas({}), {} as Room, {} as Art)
}

beforeEach(() => {
  now = 0
  vi.clearAllMocks()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})

describe('проба видеокарты', () => {
  it('быстрая видеокарта: долгая сборка шейдеров показу не мешает', () => {
    expect(film(8)).not.toBeNull()
    expect(flight.render).toHaveBeenCalledTimes(2)
    expect(flight.dispose).not.toHaveBeenCalled()
  })

  it('медленная видеокарта: сцены нет, память освобождена', () => {
    expect(film(400)).toBeNull()
    expect(flight.dispose).toHaveBeenCalledOnce()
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
