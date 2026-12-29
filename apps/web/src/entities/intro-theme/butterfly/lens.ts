// Размытие по глубине. Сцена пишет в альфу, насколько точка не в фокусе; резкий силуэт не должен расплываться на фон
import type { Gpu } from '../stage/gpu'
import { LENS_FRAGMENT, LENS_VERTEX } from './shaders'

export type Lens = {
  prepare: (width: number, height: number) => void
  begin: () => void
  finish: (strength: number) => void
  // Отдаёт память кадра; prepare займёт её снова
  release: () => void
}

const SAMPLES = [2, 4]
const APERTURE = 0.0027

// null — видеокарта не сглаживает такой кадр: сцена остаётся без размытия
export function createLens(gl: WebGL2RenderingContext, gpu: Gpu, unit: number): Lens | null {
  const formats = [gl.RGBA8, gl.DEPTH_COMPONENT24]
  const supported = formats.map((format) => [...gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array])
  const samples = SAMPLES.find((count) => supported.every((values) => values.includes(count)))
  if (!samples) return null
  const scene = gpu.framebuffer()
  const resolve = gpu.framebuffer()
  const color = gpu.renderbuffer()
  const depth = gpu.renderbuffer()
  const image = gpu.texture()
  const array = gpu.vertexArray()
  const { program, at } = gpu.program(LENS_VERTEX, LENS_FRAGMENT)
  gl.useProgram(program)
  gl.uniform1i(at('camera'), unit)
  let width = 0
  let height = 0

  function prepare(w: number, h: number) {
    if (w === width && h === height) return
    allocate(w, h)
  }

  function release() {
    if (width > 1) allocate(1, 1)
  }

  function allocate(w: number, h: number) {
    width = w
    height = h
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, image)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolve)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene)
    for (const [buffer, format, attachment] of [
      [color, gl.RGBA8, gl.COLOR_ATTACHMENT0],
      [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
    ] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples!, format, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer)
    }
    const isComplete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!isComplete) throw new Error('Видеокарта не создала сглаженный кадр')
  }

  function finish(strength: number) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolve)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindVertexArray(array)
    gl.useProgram(program)
    gl.disable(gl.DEPTH_TEST)
    const radius = strength * Math.min(width, height) * APERTURE
    gl.uniform2f(at('aperture'), radius / width, radius / height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)
  }

  return { prepare, begin: () => gl.bindFramebuffer(gl.FRAMEBUFFER, scene), finish, release }
}
