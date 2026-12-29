// Учёт всего, что занято на видеокарте: освобождается одним вызовом
export type Program = {
  program: WebGLProgram
  at: (name: string) => WebGLUniformLocation | null
  // Число уходит на видеокарту, только если изменилось; программа должна быть выбрана
  setFloat: (name: string, value: number) => void
  setInteger: (name: string, value: number) => void
}
export type Gpu = ReturnType<typeof createGpu>

const HEADER = '#version 300 es\n'
const PRECISION = '\nprecision highp float;\n'

export function createGpu(gl: WebGL2RenderingContext) {
  const garbage: (() => void)[] = []

  function keep<T>(resource: T, free: (resource: T) => void): T {
    garbage.push(() => free(resource))
    return resource
  }

  function program(vertex: string, fragment: string, defines = ''): Program {
    const linked = keep(gl.createProgram(), (it) => gl.deleteProgram(it))
    const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Видеокарта не создала шейдер')
      gl.shaderSource(shader, HEADER + defines + PRECISION + source)
      gl.compileShader(shader)
      gl.attachShader(linked, shader)
      return shader
    })
    gl.linkProgram(linked)
    const isLinked = gl.getProgramParameter(linked, gl.LINK_STATUS)
    const reason = isLinked ? '' : [gl.getProgramInfoLog(linked), ...shaders.map((shader) => gl.getShaderInfoLog(shader))].join('\n')
    shaders.forEach((shader) => gl.deleteShader(shader))
    if (!isLinked) throw new Error(`Шейдер не собран: ${reason}`)
    const locations = new Map<string, WebGLUniformLocation | null>()
    function at(name: string) {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(linked, name))
      return locations.get(name) ?? null
    }
    const sent = new Map<string, number>()
    function setFloat(name: string, value: number) {
      if (sent.get(name) === value) return
      sent.set(name, value)
      gl.uniform1f(at(name), value)
    }
    function setInteger(name: string, value: number) {
      if (sent.get(name) === value) return
      sent.set(name, value)
      gl.uniform1i(at(name), value)
    }
    return { program: linked, at, setFloat, setInteger }
  }

  return {
    program,
    texture: () => keep(gl.createTexture(), (it) => gl.deleteTexture(it)),
    buffer: () => keep(gl.createBuffer(), (it) => gl.deleteBuffer(it)),
    vertexArray: () => keep(gl.createVertexArray(), (it) => gl.deleteVertexArray(it)),
    framebuffer: () => keep(gl.createFramebuffer(), (it) => gl.deleteFramebuffer(it)),
    renderbuffer: () => keep(gl.createRenderbuffer(), (it) => gl.deleteRenderbuffer(it)),
    dispose() {
      garbage.splice(0).forEach((free) => free())
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
