import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function context(name: string, lost = false) {
  const loseContext = vi.fn()
  return {
    RENDERER: 1,
    getParameter: () => name,
    getExtension: (extension: string) => extension === 'WEBGL_lose_context' ? { loseContext } : null,
    isContextLost: () => lost,
    loseContext,
  }
}

const getContext = vi.fn()

beforeEach(() => {
  vi.resetModules()
  getContext.mockReset()
  vi.stubGlobal('document', { createElement: () => ({ getContext }) })
})
afterEach(() => vi.unstubAllGlobals())

describe('проверка аппаратного WebGL', () => {
  it('классификация слабой видеокарты использует результат уже выполненной аппаратной пробы', async () => {
    const gl = context('Adreno (TM) 610')
    getContext.mockReturnValue(gl)
    const { hasGraphics, GRAPHICS_OPTIONS } = await import('./device')
    const { hasWeakGraphics } = await import('./weakGraphics')
    expect(hasGraphics()).toBe(true)
    expect(hasWeakGraphics()).toBe(true)
    expect(getContext).toHaveBeenCalledExactlyOnceWith('webgl2', GRAPHICS_OPTIONS)
    expect(gl.loseContext).toHaveBeenCalledOnce()
  })

  it('не запоминает временную потерю контекста', async () => {
    const failed = context('Adreno (TM) 610', true)
    const real = context('Adreno (TM) 610')
    getContext.mockReturnValueOnce(failed).mockReturnValueOnce(real)
    const { hasGraphics } = await import('./device')
    expect(hasGraphics()).toBe(false)
    expect(hasGraphics()).toBe(true)
    expect(getContext).toHaveBeenCalledTimes(2)
    expect(failed.loseContext).toHaveBeenCalledOnce()
    expect(real.loseContext).toHaveBeenCalledOnce()
  })

  it('после недоступного контекста слабая видеокарта может быть распознана при следующей пробе', async () => {
    const gl = context('Mali-G52')
    getContext.mockReturnValueOnce(null).mockReturnValueOnce(gl)
    const { hasWeakGraphics } = await import('./weakGraphics')
    expect(hasWeakGraphics()).toBe(false)
    expect(hasWeakGraphics()).toBe(true)
    expect(hasWeakGraphics()).toBe(true)
    expect(getContext).toHaveBeenCalledTimes(2)
    expect(gl.loseContext).toHaveBeenCalledOnce()
  })

  it('программный WebGL не выдаётся за аппаратный и не мешает перепроверить настоящий GPU', async () => {
    const software = context('SwiftShader')
    getContext.mockReturnValueOnce(software).mockReturnValueOnce(context('Adreno (TM) 610'))
    const { hasGraphics } = await import('./device')
    const { hasWeakGraphics } = await import('./weakGraphics')
    expect(hasGraphics()).toBe(false)
    expect(hasWeakGraphics()).toBe(true)
    expect(getContext).toHaveBeenCalledTimes(2)
    expect(software.loseContext).toHaveBeenCalledOnce()
  })
})
