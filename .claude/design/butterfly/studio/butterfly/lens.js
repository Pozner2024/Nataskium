// The scene writes the circle of confusion into alpha. Preserve an in-focus silhouette
// when sampling behind the butterfly or across the edge of a window frame.
function createLens(gl) {
  const formats = [gl.RGBA8, gl.DEPTH_COMPONENT24]
  const supported = formats.map(format => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES))
  const samples = [2, 4].find(n => supported.every(values => values.includes(n)))
  if (!samples) return null
  const scene = gl.createFramebuffer(),
    resolve = gl.createFramebuffer()
  const buffers = formats.map(() => gl.createRenderbuffer())
  const image = gl.createTexture()
  const vao = gl.createVertexArray()
  const program = gl.createProgram()
  const vertex = `
  out vec2 uv;
  void main(){
    uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(uv*2.-1.,0.,1.);
  }`
  const fragment = `
  in vec2 uv;
  uniform sampler2D camera;
  uniform vec2 aperture;
  out vec4 pixel;
  void main(){
    vec4 center=texture(camera,uv);
    vec3 rgb=center.rgb;
    if(center.a>.085){
      float total=1.;
      vec2 stepSize=center.a*aperture;
      vec2 tap=vec2(1.,0.);
      const mat2 rotation=mat2(-.73737,.67549,-.67549,-.73737);
      for(int i=0;i<8;i++){
        vec4 p=texture(camera,uv+tap*stepSize*sqrt((float(i)+.5)/8.));
        float w=smoothstep(.0,.32,p.a+.06-center.a*.19);
        rgb+=p.rgb*w;
        total+=w;
        tap=rotation*tap;
      }
      rgb/=total;
    }
    pixel=vec4(rgb,1.);
  }`
  for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment]
    ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + src)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const aperture = gl.getUniformLocation(program, 'aperture')
  gl.uniform1i(gl.getUniformLocation(program, 'camera'), 7)
  let width = 0,
    height = 0

  function resize(w, h) {
    width = w;
    height = h
    gl.activeTexture(gl.TEXTURE7)
    gl.bindTexture(gl.TEXTURE_2D, image)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolve)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene)
    for (const [i, format] of formats.entries()) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffers[i])
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffers[
        i])
    }
    gl.activeTexture(gl.TEXTURE6)
  }

  function prepare(w, h) {
    if (w !== width || h !== height) {
      resize(w, h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }
  }

  function begin(w, h) {
    prepare(w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene)
  }

  function finish(strength) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolve)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindVertexArray(vao)
    gl.useProgram(program)
    gl.disable(gl.DEPTH_TEST)
    const radius = strength * min(width, height) * .0042
    gl.uniform2f(aperture, radius / width, radius / height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)
  }
  return {
    prepare,
    begin,
    finish
  }
}
