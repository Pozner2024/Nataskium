let hardwareRenderer: string | undefined

export function rendererName(gl: WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

// Используем сведения уже сделанной аппаратной пробы вместо второго временного холста.
export function readHardwareProbe(): string | undefined {
  return hardwareRenderer
}

export function recordHardwareProbe(renderer?: string): void {
  hardwareRenderer = renderer
}
