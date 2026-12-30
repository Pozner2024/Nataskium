function createBlossomRenderer(canvas, sea, dusk, petals, canopy) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
  if (!gl) return null
  const mesh = createBlossomGeometry()
  const resources = []
  const keep = (name, obj) => {
    resources.push(() => gl['delete' + name](obj))
    return obj
  }

  function compile(vs, fs) {
    const program = keep('Program', gl.createProgram())
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const uniforms = {}
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(program, i)
      uniforms[name] = gl.getUniformLocation(program, name)
    }
    return { program, uniforms }
  }
  const { vertex, depth, fragment, backdropVertex, backdropFragment } = BlossomShaders
  const shade = compile(vertex, fragment)
  const shadow = compile(vertex, depth)
  const room = compile(backdropVertex, backdropFragment)
  const lens = compile(backdropVertex, BlossomShaders.lensFragment)
  const vao = keep('VertexArray', gl.createVertexArray())
  gl.bindVertexArray(vao)
  for (const [target, data] of [[gl.ARRAY_BUFFER, mesh.vertices], [gl.ELEMENT_ARRAY_BUFFER, mesh.indices]]) {
    gl.bindBuffer(target, keep('Buffer', gl.createBuffer()))
    gl.bufferData(target, data, gl.STATIC_DRAW)
  }
  let offset = 0
  for (const [loc, size] of [3, 3, 3, 1, 2].entries()) {
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 48, offset)
    offset += size * 4
  }

  function useTexture(unit, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
  }

  function texture(unit, src) {
    const tex = keep('Texture', gl.createTexture())
    useTexture(unit, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, src ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    if (src) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    return tex
  }
  texture(0, sea)
  texture(1, createDeskArt(canopy))
  texture(2, dusk)
  texture(7, petals)
  const shadowSize = 1024
  const mirrorWidth = 320,
    mirrorHeight = 568

  function buffer(width, height, isShadow) {
    const fb = keep('Framebuffer', gl.createFramebuffer())
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    const tex = texture(isShadow ? 3 : 4)
    if (isShadow) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT,
        null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0)
      gl.drawBuffers([gl.NONE])
      gl.readBuffer(gl.NONE)
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      const depthBuffer = keep('Renderbuffer', gl.createRenderbuffer())
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer)
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('WebGL framebuffer')
    return { fb, tex }
  }
  // Draw the focus distance into alpha alongside the scene, then resolve MSAA once.
  function createCamera(width, height) {
    const formats = [gl.RGBA8, gl.DEPTH_COMPONENT24]
    const counts = formats.map(format => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES))
    const samples = [2, 4].find(n => counts.every(values => values.includes(n)))
    if (!samples) return null
    const scene = keep('Framebuffer', gl.createFramebuffer())
    const resolve = keep('Framebuffer', gl.createFramebuffer())
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene)
    for (const [i, format] of formats.entries()) {
      const attachment = keep('Renderbuffer', gl.createRenderbuffer())
      gl.bindRenderbuffer(gl.RENDERBUFFER, attachment)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER,
        attachment)
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolve)
    const photo = texture(6)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, photo, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null

    function present(t) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolve)
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(lens.program)
      gl.uniform1i(lens.uniforms.camera, 6)
      gl.uniform1f(lens.uniforms.time, t)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enable(gl.DEPTH_TEST)
    }
    return { scene, present }
  }
  const camera = createCamera(canvas.width, canvas.height)
  const sun = buffer(shadowSize, shadowSize, true)
  const mirror = buffer(mirrorWidth, mirrorHeight, false)
  const rawDepth = keep('Sampler', gl.createSampler())
  gl.samplerParameteri(rawDepth, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.samplerParameteri(rawDepth, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  useTexture(5, sun.tex)
  gl.bindSampler(5, rawDepth)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  for (const { program, uniforms: u } of [shade, room, shadow]) {
    gl.useProgram(program)
    if (u.botanical) gl.uniform1i(u.botanical, 7)
    for (const [i, name] of ['room', 'atlas', 'wallpaper', 'shadowMap', 'reflection', 'blockers'].entries()) {
      if (u[name]) gl.uniform1i(u[name], i)
    }
  }

  function activate({ program, uniforms: u }, state, pass) {
    gl.useProgram(program)
    gl.uniform1i(u.pass, pass)
    gl.uniform2f(u.pivot, Blossom.axle, Blossom.hinge)
    gl.uniform1f(u.time, state.t)
    if (pass === 1) return u
    gl.uniform3fv(u.eye, state.eye)
    gl.uniform3fv(u.upAxis, state.up)
    gl.uniform3fv(u.rightAxis, state.right)
    gl.uniform3fv(u.forward, state.forward)
    gl.uniform2f(u.lens, state.lens * state.aspect, state.lens)
    gl.uniform1f(u.power, state.power)
    gl.uniform1f(u.focusDistance, state.focusDistance)
    gl.uniform2f(u.resolution, canvas.width, canvas.height)

    for (const name of ['base', 'book', 'mug', 'journal', 'glasses', 'pen']) {
      const [x, y, z] = state.items[name]
      gl.uniform4f(u[name === 'base' ? 'baseItem' : name], x, y, z, Number(state.visible[name]))
    }
    return u
  }

  function draw(state, pass) {
    const u = activate(pass === 1 ? shadow : shade, state, pass)
    for (const { name, start, end } of mesh.groups) {
      if (pass && ['desk', 'terrace', 'parapet', 'lenses'].includes(name)) continue
      if (name === 'branches' && (pass === 2 || state.t > 11.1)) continue
      const key = name === 'lenses' ? 'glasses' : name
      if (state.visible[key] === false) continue
      gl.uniform4fv(u.model, state.items[key])
      gl.uniform1f(u.tilt, key === 'petal' ? state.petalTilt : 0)
      gl.uniform1f(u.pitch, key === 'petal' ? state.petalPitch : 0)
      gl.uniform1f(u.roll, key === 'pen' ? state.penPitch : 0)
      gl.uniform1f(u.lid, name === 'lid' ? state.lid : -1)
      if (name === 'lenses') {
        gl.enable(gl.BLEND)
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      }
      gl.drawElements(gl.TRIANGLES, end - start, gl.UNSIGNED_INT, start * 4)
      if (name === 'lenses') gl.disable(gl.BLEND)
    }
  }
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)
  let lastShadow = -1

  function render(state) {
    if (gl.isContextLost()) return
    const pose = Math.min(state.t, 7.83)
    if (lastShadow !== pose) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, sun.fb)
      gl.viewport(0, 0, shadowSize, shadowSize)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      draw(state, 1)
      lastShadow = pose
    }
    if (state.t > 1.94 && state.t < 12.57) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb)
      useTexture(4, null)
      gl.viewport(0, 0, mirrorWidth, mirrorHeight)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      draw(state, 2)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      useTexture(4, mirror.tex)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, camera?.scene ?? null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    activate(room, state, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)
    draw(state, 0)
    camera?.present(state.t)
  }

  function dispose() {
    gl.useProgram(null)
    gl.bindVertexArray(null)
    for (const release of resources.reverse()) release()
  }
  return { render, dispose }
}
