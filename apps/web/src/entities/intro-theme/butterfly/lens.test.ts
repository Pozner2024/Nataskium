import { describe, expect, it, vi } from 'vitest'
import type { Gpu } from '../stage/gpu'
import { createLens } from './lens'

const FRAME_COMPLETE = 36053

function build() {
  const texImage2D = vi.fn()
  const known: Record<string, unknown> = {
    texImage2D,
    FRAMEBUFFER_COMPLETE: FRAME_COMPLETE,
    checkFramebufferStatus: () => FRAME_COMPLETE,
    getInternalformatParameter: () => new Int32Array([4, 2]),
  }
  const gl = new Proxy(known, { get: (target, name: string) => target[name] ?? (name === name.toUpperCase() ? 0 : () => {}) })
  const create = () => ({})
  const gpu = { program: () => ({ program: {}, at: () => null }), texture: create, vertexArray: create, framebuffer: create, renderbuffer: create }
  const lens = createLens(gl as unknown as WebGL2RenderingContext, gpu as unknown as Gpu, 7)!
  const sizes = () => texImage2D.mock.calls.map((call) => [call[3], call[4]])
  return { lens, sizes }
}

describe('память кадра с размытием', () => {
  it('занимается только при смене размера', () => {
    const { lens, sizes } = build()
    lens.prepare(640, 360)
    lens.prepare(640, 360)
    lens.prepare(320, 180)
    expect(sizes()).toEqual([[640, 360], [320, 180]])
  })

  it('отдаётся один раз, хотя release вызывают в каждом кадре', () => {
    const { lens, sizes } = build()
    lens.release()
    lens.prepare(640, 360)
    lens.release()
    lens.release()
    lens.release()
    expect(sizes()).toEqual([[640, 360], [1, 1]])
    lens.prepare(640, 360)
    expect(sizes()).toHaveLength(3)
  })
})
