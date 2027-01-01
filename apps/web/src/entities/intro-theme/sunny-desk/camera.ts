// Сглаженный кадр сцены и размытие по глубине при выводе на холст
import type { Gpu } from '../stage/gpu'
import { LENS_FRAGMENT, SCREEN_VERTEX } from './shaders'

export type Camera = {
  // Дальше сцена рисуется в сглаженный кадр такого размера
  begin: (width: number, height: number) => void
  // Выводит кадр на холст; strength 0 — без размытия
  finish: (time: number, strength: number) => void
}

const SAMPLES = [2, 4]
// Как в LENS_FRAGMENT: дальше виньетки нет
const VIGNETTE_END = 10.48

// null — видеокарта не сглаживает такой кадр: сцена рисуется прямо на холст
export function createCamera(gl: WebGL2RenderingContext, gpu: Gpu, unit: number, canBlur = true): Camera | null {
  const formats = [gl.RGBA8, gl.DEPTH_COMPONENT24]
  const supported = formats.map((format) => [...gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array])
  const samples = SAMPLES.find((count) => supported.every((counts) => counts.includes(count)))
  if (!samples) return null
  const scene = gpu.framebuffer()
  const resolve = gpu.framebuffer()
  const color = gpu.renderbuffer()
  const depth = gpu.renderbuffer()
  const image = gpu.texture()
  const { program, at, setFloat } = gpu.program(SCREEN_VERTEX, LENS_FRAGMENT, canBlur ? '' : '#define NO_BLUR')
  gl.useProgram(program)
  gl.uniform1i(at('camera'), unit)
  let width = 0
  let height = 0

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
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала сглаженный кадр')
  }

  function begin(w: number, h: number) {
    if (w !== width || h !== height) allocate(w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene)
  }

  function finish(time: number, strength: number) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolve)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    // После угасания виньетки не читаем текстуру сглаженного кадра в шейдере второй раз.
    // Источник уже однослойный: blit в непрозрачный холст не требует совпадения форматов MSAA.
    if ((!canBlur || strength === 0) && time >= VIGNETTE_END) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, resolve)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(program)
    setFloat('time', time)
    setFloat('strength', strength)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)
  }

  return { begin, finish }
}
