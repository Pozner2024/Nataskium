import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'

// 1536 инстансов цифр, один атлас и один draw call на кадр. Прототип number-cube/quiet10a.
export const DURATION = 10
export const HANDOFF_SECONDS = 9.08
const ORBIT_START = 3.5
const ORBIT_END = 7.45
const PROTOTYPE_ORBIT_SECONDS = 4.95
const MOBILE_WIDTH = 600
// Телефон на боку. Низкое окно ноутбука выше
const MOBILE_HEIGHT = 500
const LOW_CORE_COUNT = 4
const QUALITY = {
  desktop: { pixels: 1_200_000, dpr: 1.65, fps: 60 },
  mobile: { pixels: 560_000, dpr: 1.5, fps: 30 },
  weak: { pixels: 350_000, dpr: 1.25, fps: 30 },
}
const ATLAS_CELL = 128
const FACE_SIZE = 16
const FINAL_TIME = 10.87

function sceneTime(t: number): number {
  if (t <= ORBIT_START) return t
  if (t < ORBIT_END) return ORBIT_START + (t - ORBIT_START) * PROTOTYPE_ORBIT_SECONDS / (ORBIT_END - ORBIT_START)
  return Math.min(FINAL_TIME, t + 1)
}

const clamp = (x: number) => Math.min(1, Math.max(0, x))
function smooth(a: number, b: number, t: number) {
  const f = clamp((t - a) / (b - a))
  return f * f * (3 - 2 * f)
}

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 cell;
layout(location=1) in vec4 seed;
uniform float time;
uniform vec2 res;
out vec2 uv;
flat out vec4 paint;
float ease(float a,float b,float t){return smoothstep(a,b,t);}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
// Вычисления одинаковы для всех вершин — один раз на CPU перед кадром.
uniform vec4 orientation;
vec3 turn(vec3 p){
 p.xz=mat2(orientation.x,orientation.y,-orientation.y,orientation.x)*p.xz;
 p.yz=mat2(orientation.z,orientation.w,-orientation.w,orientation.z)*p.yz;
 return p;
}
float cameraZ;
vec2 proj(vec3 p){return p.xy*7./max(.16,cameraZ-p.z);}
void main(){
 vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
 vec2 v=corners[gl_VertexID];uv=.5+.5*vec2(v.x,-v.y);
 float f=cell.z;
 vec3 n=f<2.?vec3(0,0,1):f<4.?vec3(1,0,0):vec3(0,1,0);
 n*=mod(f,2.)<.5?1.:-1.;
 vec3 right=f<2.?vec3(n.z,0,0):f<4.?vec3(0,0,-n.x):vec3(1,0,0);
 vec3 up=cross(n,right);
 vec3 p=turn(n+cell.x*right+cell.y*up);
 float facing=dot(turn(n),normalize(vec3(0.,0.,7.)-p));
 vec2 aspect=res/min(res.x,res.y);
 float scale=min(aspect.x*.287,aspect.y*.194);
 float dive=clamp((time-8.45)/2.37,0.,1.);
 float enter=smoothstep(.03,1.,dive);
 cameraZ=7.-6.97*enter;
 scale*=1.-.55*smoothstep(.58,1.,dive);
 float loose=smoothstep(.57+.11*seed.w,.94+.05*seed.w,dive)*step(turn(n).z,0.);
 float depth=.15+.67*seed.z;
 vec2 drift=vec2(sin(seed.w*19.+time*.5),cos(seed.w*37.+time*.47))*.023;
 vec2 spread=(seed.xy*.91*aspect+drift)*depth;
 p=mix(p,vec3(spread/(7.*scale),-depth),loose);
 float distanceZ=cameraZ-p.z;
 float nearLens=1.-smoothstep(.55,3.8,distanceZ);
 if(distanceZ<.14){gl_Position=vec4(3.,3.,0.,1.);return;}
 vec2 target=proj(p)*scale+vec2(0.,.022+.009*sin(time*2.7));
 float z=seed.z;
 float focal=1./max(.11,z+.18-.12*time);
 vec2 start=seed.xy*aspect*focal*z;
 start+=vec2(sin(seed.w*19.+time*.5),cos(seed.w*37.+time*.47))*.025*focal;
 float timing=pow(seed.w,4.);
 float k=ease(1.44+timing*.86,2.17+timing*1.33,time);
 vec2 pos=mix(start,target,k)+vec2(-start.y,start.x)*(.35+seed.x*.26)*sin(k*3.141593);
 vec2 offset=rot(seed.x*.42+.16*sin(time+timing*7.))*v;
 float focus=clamp(abs(focal-1.09)*.56,0.,1.);
 float sz=.020*focal*(.77+.47*seed.w);
 if(gl_InstanceID<4){sz*=2.35;focus=.46;}
 vec2 freeOffset=offset*sz*(1.+focus*.4);
 vec2 plane=(proj(p+turn(right*v.x+up*v.y)*.105)-proj(p))*scale;
 vec2 projected=turn(right).xy;
 vec2 axis=projected/max(length(projected),.00001);
 vec2 aligned=mat2(axis,vec2(-axis.y,axis.x))*v;
 plane=mix(plane,(f>3.5?aligned:v)*scale*.092,.25);
 vec2 delta=mix(freeOffset,plane,k);
  float proximity=7./max(.28,distanceZ);
 delta=mix(delta,v*min(.32,scale*.103*proximity),smoothstep(.42,.79,dive));
 float lens=1./max(.31,distanceZ);
 float haze=clamp(abs(lens-.87)*.46,0.,.9);
 delta=mix(delta,offset*(.032+.019*seed.w)*lens*(1.+haze*.55),loose);
 if(any(greaterThan(abs(pos),aspect*.5+vec2(.34)))){gl_Position=vec4(3.,3.,0.,1.);return;}
 gl_Position=vec4((pos+delta)*2./aspect,0.,1.);
 float visibility=mix(.014,.97,smoothstep(-.02,.36,facing));
 float alpha=mix(clamp(focal*.56,.08,.91)*(.4+.6*seed.w),visibility,k);
 float sweep=clamp((time-4.1)/3.96,0.,1.);
 float wave=dot(p,vec3(.76,.62,-.25))-mix(-1.92,1.92,sweep);
 float crest=1.-smoothstep(.14,.43,abs(wave));
 uint id=uint(gl_InstanceID);
 uint key=((id&255u)*173u+71u*(id>>8u))&255u;
 key=((key^(key>>4u))*149u)&255u;
 float baseGold=key<46u?1.:0.;
 float gold=mix(step(.80,fract(seed.w*45.67)),max(baseGold,crest),k);
 float inside=smoothstep(.61,.86,dive);
 alpha=mix(alpha,.18+.21*seed.w,inside);
 alpha=mix(alpha,clamp(.65*lens,.22,.85)*(.48+.48*seed.w),loose);
 alpha*=smoothstep(.14,.53,distanceZ);
 float blur=mix(focus,0.,k)+nearLens*mix(.83,.12,smoothstep(.74,1.,dive));
 blur=mix(blur,haze,loose);
 paint=vec4(cell.w,gold,alpha*ease(0.,.38,time),min(1.,blur));
}`
const fragment = `#version 300 es
precision highp float;
uniform sampler2D atlas;
in vec2 uv;
flat in vec4 paint;
out vec4 color;
void main(){
 float row=paint.w*3.;
 vec2 st=(vec2(paint.x,floor(row))+uv)/vec2(10.,4.);
 float lod=clamp(log2(max(1.,length(fwidth(uv))*80.))-.6,0.,4.);
 float ink=textureLod(atlas,st,lod).a; if(row>.005)ink=mix(ink,textureLod(atlas,st+vec2(0.,.25),lod).a,fract(row));
 vec3 tint=mix(vec3(.961,.937,.886),vec3(255.,198.,92.)/255.,paint.y);
 color=vec4(tint,ink*paint.z);
}`

function glyphData() {
  let state = 8439
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const data = new Float32Array(6 * FACE_SIZE * FACE_SIZE * 8)
  let i = 0
  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < FACE_SIZE; y++) {
      for (let x = 0; x < FACE_SIZE; x++) {
        const depth = 0.24 + random() ** 0.59 * 3.5
        data.set([(x - 7.5) / 8, (y - 7.5) / 8, face, Math.floor(random() * 10), (random() - 0.5) * 1.5, (random() - 0.5) * 1.5, depth, random()], i)
        i += 8
      }
    }
  }
  const hero = [[8, -0.34, 0.33], [3, 0.37, 0.18], [6, -0.27, -0.28], [5, 0.32, -0.38]] as const
  hero.forEach(([digit, x, y], index) => data.set([digit, x * 1.5, y * 1.5, 0.165, 0.71 - index * 0.045], index * 8 + 3))
  return data
}

function makeAtlas() {
  const sheet = document.createElement('canvas')
  sheet.width = 10 * ATLAS_CELL
  sheet.height = 4 * ATLAS_CELL
  const ctx = sheet.getContext('2d')
  if (!ctx) return null
  ctx.font = '400 70px Menlo, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.shadowColor = '#ffffff80'
  ctx.shadowBlur = 6
  for (const [row, blur] of [0, 2, 5, 10].entries()) {
    ctx.filter = `blur(${blur}px)`
    for (let i = 0; i < 10; i++) ctx.fillText(String(i), (i + 0.5) * ATLAS_CELL, (row + 0.53) * ATLAS_CELL)
  }
  return sheet
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
  gl.deleteShader(shader)
  return null
}

export function pickQuality(width: number, height: number, cores: number, isWeak: boolean) {
  if (isWeak) return QUALITY.weak
  return width < MOBILE_WIDTH || height < MOBILE_HEIGHT || cores <= LOW_CORE_COUNT ? QUALITY.mobile : QUALITY.desktop
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false, powerPreference: 'low-power' })
  if (!gl) return null
  if (isSoftware(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const isWeak = isWeakGraphics(gl)
  const cores = navigator.hardwareConcurrency || LOW_CORE_COUNT
  let profile = pickQuality(canvas.clientWidth, canvas.clientHeight, cores, isWeak)
  const program = gl.createProgram()
  const vs = compile(gl, gl.VERTEX_SHADER, vertex)
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment)
  const buffer = gl.createBuffer()
  const texture = gl.createTexture()
  const sheet = makeAtlas()
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    gl!.deleteTexture(texture)
    gl!.deleteBuffer(buffer)
    gl!.deleteProgram(program)
    gl!.getExtension('WEBGL_lose_context')?.loseContext()
  }
  if (!program || !vs || !fs || !buffer || !texture || !sheet) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    dispose()
    return null
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { dispose(); return null }
  gl.useProgram(program)
  const data = glyphData()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  sheet.width = sheet.height = 1
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(2 / 255, 6 / 255, 16 / 255, 1)
  const time = gl.getUniformLocation(program, 'time')
  const res = gl.getUniformLocation(program, 'res')
  const orientation = gl.getUniformLocation(program, 'orientation')
  let quality = 1
  function resize() {
    if (disposed) return
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    profile = pickQuality(w, h, cores, isWeak)
    const ratio = Math.min(window.devicePixelRatio || 1, profile.dpr, Math.sqrt(profile.pixels / (w * h))) * quality
    const pw = Math.max(1, Math.round(w * ratio)), ph = Math.max(1, Math.round(h * ratio))
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw
      canvas.height = ph
      gl!.viewport(0, 0, pw, ph)
    }
    gl!.uniform2f(res, w, h)
  }
  resize()
  const renderer = {
    resize,
    get targetFps() { return profile.fps },
    reduceResolution() {
      if (quality <= 0.75) return
      quality = Math.max(0.75, quality * 0.86)
      resize()
    },
    draw(elapsed: number) {
      if (disposed) return
      const t = sceneTime(elapsed)
      const a = clamp((t - ORBIT_START) / PROTOTYPE_ORBIT_SECONDS)
      const yaw = 0.64 + 0.16 * Math.min(t - ORBIT_START, 0) + 2.59 * a * a * (3 - 2 * a) + 0.792 * a * (1 - a) * (1 - a) + 0.09 * smooth(8.45, 10.8, t)
      const pitch = 0.52 + 0.026 * Math.sin(t * 1.3) - 0.26 * smooth(8.45, 10.8, t)
      gl.uniform4f(orientation, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch))
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(time, t)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, data.length / 8)
    },
    dispose,
  }
  // Репетиция под обложкой: чтение точки ждёт, пока видеокарта подготовит всё для первого кадра
  renderer.draw(0)
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  return renderer
}
