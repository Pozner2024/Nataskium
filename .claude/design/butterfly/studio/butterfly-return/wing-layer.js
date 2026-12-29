// The last camera view stays on the GPU. Only the curved wings, bodies and
// their shadows need drawing during a response, even on a large display.
function createWingLayer(view, atlas, all) {
  const gl = view.getContext('webgl2')
  const program = gl.createProgram()
  const vao = gl.createVertexArray()
  const vertex = `#version 300 es
    precision highp float;
    uniform highp int pass;
    uniform vec4 origin, pose;
    uniform vec2 screen;
    uniform vec3 joint;
    uniform vec4 motion;
    out vec2 local, paper;
    out float light, height;
    void main() {
      if(pass == 0) {
        local = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
        gl_Position = vec4(local * 2. - 1., 0., 1.);
        return;
      }

      // Each row has a centre strip for the thorax and antennae. Its edges
      // run through the transparent gap between each antenna and forewing.
      int cell = gl_VertexID / 6, corner = gl_VertexID % 6;
      int col = cell % 33, row = cell / 33;
      float u = (corner == 1 || corner == 2 || corner == 4) ? 1. : 0.;
      float v = (float(row) + float(corner == 2 || corner >= 4)) / 28.;
      float side = sign(float(col - 16));
      float seam = joint.y + max(0., joint.z - v) * .82;
      float x = joint.x + mix(-seam, seam, u);
      if (col < 16) x = (joint.x - seam) * (float(col) + u) / 16.;
      if (col > 16) x = mix(joint.x + seam, 1., (float(col - 17) + u) / 16.);
      local = vec2(x, v);
      paper = (origin.xy + (local - .5) * origin.zw) / screen;
      paper.y = 1. - paper.y;

      float reach = abs(side) * max(0., abs(x - joint.x) - joint.y);
      float bend = motion.x * (1.065 - .21*v) + motion.y * (v - .42);
      bend *= 1. - .18 * reach;
      vec3 p = vec3(x - .5 + side * reach * (cos(bend) - 1.), v - .5,
                    reach * sin(bend) + .032 * motion.x * sin(reach * 6.));
      float roll = motion.z;
      p.xz = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xz;
      float pitch = motion.w;
      p.yz = mat2(cos(pitch), -sin(pitch), sin(pitch), cos(pitch)) * p.yz;
      height = max(0., p.z);
      light = 1. - .24 * (1. - cos(bend)) + .15 * side * sin(bend + roll);
      vec2 offset = p.xy * origin.zw * pose.z;
      offset = mat2(cos(pose.w), sin(pose.w), -sin(pose.w), cos(pose.w)) * offset;
      if (pass == 1) offset += vec2(.21, .29) * height * origin.z;
      else offset *= 1. / (1. - p.z * .29);
      vec2 point = (pose.xy + offset) / screen;
      gl_Position = vec4(point * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
    }`
  const fragment = `#version 300 es
    precision highp float;
    uniform highp int pass;
    uniform sampler2D sprites, printed, backdrop;
    uniform vec2 tile;
    uniform float lift, colorMix;
    in vec2 local, paper;
    in float light, height;
    out vec4 pixel;
    void main() {
      if (pass == 0) {
        pixel = vec4(texture(backdrop, local).rgb, 1.);
        return;
      }
      vec2 coord = (tile + clamp(local, .012, .988)) / vec2(4., 3.);
      if (pass == 1) {
        float soft = 1.7 + 3.9 * height + 1.5 * lift;
        float coverage = textureLod(sprites, coord, soft).a;
        pixel = vec4(.19, .115, .052, coverage * .245 * colorMix * (1. - lift));
        return;
      }
      vec4 specimen = texture(sprites, coord);
      vec3 ink = texture(printed, paper).rgb;
      float outside = max(abs(paper.x - .5), abs(paper.y - .5));
      // Preserve dark edges and fine feelers thinner than a texel on the page.
      float detail = smoothstep(.14, .43, dot(ink - specimen.rgb, vec3(.299, .587, .114)));
      float reveal = max(detail, max(colorMix, smoothstep(.49, .5, outside)));
      vec3 pigment = mix(ink, specimen.rgb, reveal * .88);
      pixel = vec4(pigment * light, specimen.a);
    }`

  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertex)
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniforms = ['pass','origin','pose','screen','joint','motion','tile','lift','colorMix','sprites','printed','backdrop']
  const loc = Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(program, name)]))

  // The intro keeps texture units 0–9. Restore its active contact-shadow unit after copying.
  const sprites = 10, printed = 11, backdrop = 12, contact = 6
  const textures = []
  for (const unit of [sprites, printed, backdrop]) {
    const texture = gl.createTexture()
    textures.push(texture)
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit === sprites ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (unit === sprites) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
  }
  gl.uniform1i(loc.sprites, sprites)
  gl.uniform1i(loc.printed, printed)
  gl.activeTexture(gl.TEXTURE0 + contact)
  let crops = []

  function capture(unit, mask, width, height) {
    renderFlight(motion.sourceTime(motion.duration), width, height, null, 382, motion.duration, mask)
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, view.width, view.height, 0)
    gl.activeTexture(gl.TEXTURE0 + contact)
  }
  function resize(width, height, figures) {
    capture(backdrop, all, width, height)
    capture(printed, 0, width, height)
    const sx = view.width / width, sy = view.height / height
    crops = figures.map(p => [
      Math.floor((p.x - p.width / 2) * sx), Math.floor((height - p.y - p.inkHeight / 2) * sy),
      Math.ceil(p.width * sx) + 1, Math.ceil(p.inkHeight * sy) + 1
    ])
  }
  function draw(width, height, mask, poses) {
    gl.bindVertexArray(vao)
    gl.useProgram(program)
    gl.disable(gl.DEPTH_TEST)
    gl.uniform1i(loc.backdrop, mask === all ? backdrop : printed)
    gl.uniform1i(loc.pass, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // Only expose bare paper below the figures that have actually taken off.
    if (mask && mask !== all) {
      gl.uniform1i(loc.backdrop, backdrop)
      gl.enable(gl.SCISSOR_TEST)
      for (const [index, crop] of crops.entries()) {
        if (!(mask & (1 << index))) continue
        gl.scissor(...crop)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      gl.disable(gl.SCISSOR_TEST)
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform2f(loc.screen, width, height)
    for (const pass of [1, 2]) {
      gl.uniform1i(loc.pass, pass)
      for (const { p, x, y, angle, scale, fold, flex, roll, pitch, lift, color } of poses) {
        if (pass === 1 && (lift >= 1 || color < .01)) continue
        gl.uniform4f(loc.origin, p.x, p.y, p.width, p.height)
        gl.uniform4f(loc.pose, x + (pass === 1 ? lift * p.width * .14 : 0),
          y + (pass === 1 ? lift * p.height * .21 : 0), scale, angle)
        gl.uniform4f(loc.motion, fold, flex, roll, pitch)
        gl.uniform2f(loc.tile, p.index % 4, Math.floor(p.index / 4))
        gl.uniform3f(loc.joint, p.axis, p.hinge, p.head)
        gl.uniform1f(loc.lift, lift)
        gl.uniform1f(loc.colorMix, color)
        gl.drawArrays(gl.TRIANGLES, 0, 33 * 28 * 6)
      }
    }
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
  }
  return {
    resize, draw,
    destroy() {
      for (const texture of textures) gl.deleteTexture(texture)
      gl.deleteProgram(program)
      gl.deleteVertexArray(vao)
    }
  }
}
