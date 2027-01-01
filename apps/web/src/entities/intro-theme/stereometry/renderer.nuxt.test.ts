import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createStereometryRenderer } from './renderer'

vi.mock('./prepareContacts', () => ({ prepareContactMaps: async () => ({ street: new Uint8Array(1), city: new Uint8Array(1) }) }))

let size = { width: 390, height: 550 }
const clear = vi.fn()

beforeEach(() => {
  size = { width: 390, height: 550 }
  vi.stubGlobal('devicePixelRatio', 3)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function open() {
  const methods: Record<string, unknown> = { isContextLost: () => false, getExtension: () => null, getParameter: () => 'Apple GPU', clear }
  const gl = new Proxy(methods, { get: (target, key: string) => target[key] ?? (/^[A-Z]/.test(key) ? key : () => ({})) })
  const canvas = document.createElement('canvas')
  canvas.getContext = (() => gl) as unknown as typeof canvas.getContext
  canvas.getBoundingClientRect = () => size as DOMRect
  const renderer = createStereometryRenderer(canvas)!
  await renderer.ready
  clear.mockClear()
  return { canvas, renderer }
}

it('панель браузера меняет размер — холст ждёт следующего кадра, лишних кадров нет', async () => {
  const { canvas, renderer } = await open()
  renderer.render(1)
  const before = canvas.height
  const perFrame = clear.mock.calls.length
  size.height += 60
  renderer.resize()
  renderer.resize()
  expect(canvas.height).toBe(before)
  expect(clear).toHaveBeenCalledTimes(perFrame)
  renderer.render(1.03)
  expect(canvas.height).toBeGreaterThan(before)
  expect(clear).toHaveBeenCalledTimes(perFrame * 2)
  renderer.dispose()
})

it('сцена стоит — redraw показывает тот же момент в новом размере', async () => {
  const { canvas, renderer } = await open()
  renderer.render(1)
  const before = canvas.height
  clear.mockClear()
  size.height += 60
  renderer.resize()
  renderer.redraw()
  expect(canvas.height).toBeGreaterThan(before)
  expect(clear).toHaveBeenCalled()
  renderer.dispose()
})
