import { CONTACT_MAP_HEIGHT, CONTACT_MAP_WIDTH } from './contactMap'
import { prepareContactMaps } from './prepareContacts'
import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { CITY_FRAGMENT, CITY_VERTEX } from './shaders'
import { isWeakGraphics } from '../stage/weakGraphics'

export const CITY_INTRO_SECONDS = 8.5
export const CITY_ADVANCE_START = 20.25
export const CITY_ADVANCE_END = 22.65
export const CITY_ASCENT_START = 26.9
export const CITY_ASCENT_END = 31.9
export const CITY_IDLE_DELAY = 5
export const CITY_IDLE_END = 9.9

const MAX_PIXELS = 925_000
const WEAK_PIXELS = 560_000
const MAX_PIXEL_RATIO = 1.5
const WEAK_PIXEL_RATIO = 1.15
// Линии, линии с заливкой, заливка
const REHEARSAL = [0.5, 4, 6]
const REF_RATIO = 16/9

type Pair = [number, number]
type Triple = [number, number, number]
type Building = [number, number, number, number, number, number, number?]
type Outline = { body: Building; order: number }

function shader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const part = gl.createShader(type)
  if (!part) return null
  gl.shaderSource(part, source)
  gl.compileShader(part)
  return part
}

export function createStereometryRenderer(canvas: HTMLCanvasElement) {
  const device = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: true, alpha: false })
  if (!device) return null
  const gl = device
  if (isSoftware(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const weak = isWeakGraphics(gl)
  const program = gl.createProgram()
  if (!program) return null
  const vertex = shader(gl, gl.VERTEX_SHADER, CITY_VERTEX)
  const fragment = shader(gl, gl.FRAGMENT_SHADER, CITY_FRAGMENT)
  if (vertex && fragment) {
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
  }
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const pass = uniform('pass')
  const camera = uniform('camera')
  const shift = uniform('shift')
  const time = uniform('time')
  const turn = uniform('turn')
  const pivot = uniform('pivot')
  const resolution = uniform('resolution')
  const projection = uniform('projectionScale')
  gl.uniform1i(uniform('weakGraphics'), weak ? 1 : 0)
  const BOX = 0, CYLINDER = 1, PYRAMID = 2
  const ROSE = 0, SAGE = 1, LILAC = 2, PEACH = 3, BLUE = 4, BLUSH = 5
  const pigments = [ROSE,SAGE,LILAC,PEACH,BLUE,BLUSH]
  // Shape, centre x, front z, width, depth, height, pigment. Positive z points down the street.
  const leftCube: Building = [BOX,-5.51,8.35,1.34,1.34,1.42,ROSE]
  const rightCube: Building = [BOX,5.24,8.70,.52,.52,.54,LILAC]
  const buildings: Building[] = [
    leftCube,
    [BOX,-11.21,10.05,7.60,3.54,6.50,ROSE],
    [BOX,-8.92,14.85,4.18,3.0,3.74,SAGE],
    [BOX,-13.07,14.10,3.62,4.90,8.55,SAGE],
    [BOX,-9.78,18.55,3.20,2.70,6.18,LILAC],
    [PYRAMID,-8.45,21.40,6.36,6.36,6.52,BLUSH],
    [BOX,-13.67,20.05,3.90,5.90,11.06,SAGE],
    [BOX,-9.46,28.10,3.49,4.80,12.30,PEACH],
    [BOX,-6.175,28.80,2.61,3.69,5.23,ROSE],
    [CYLINDER,-9.16,33.15,7.67,7.67,18.10,LILAC],
    [BOX,-5.67,41.36,3.63,3.56,10.70,SAGE],
    [BOX,-14.74,28.28,6.21,4.36,17.35,BLUSH],
    rightCube,
    [BOX,7.17,8.25,2.50,2.30,3.25,PEACH],
    [CYLINDER,10.69,11.58,6.51,6.51,9.27,BLUE],
    [BOX,5.16,14.28,1.42,1.42,1.85,ROSE],
    [BOX,6.48,18.24,2.97,3.34,3.70,SAGE],
    [BOX,9.90,18.35,3.64,4.15,5.67,LILAC],
    [PYRAMID,10.68,22.64,5.86,5.86,11.91,SAGE],
    [BOX,6.29,22.03,2.83,4.02,5.68,PEACH],
    [BOX,5.12,26.50,1.52,1.66,1.55,LILAC],
    [BOX,15.04,23.20,2.73,6.50,17.90,BLUE],
    [BOX,12.71,29.88,5.10,5.12,17.74,LILAC],
    [BOX,7.38,29.18,4.84,4.31,7.66,ROSE],
    [BOX,5.11,34.21,1.49,2.62,3.21,SAGE],
    [CYLINDER,8.44,37.40,6.41,6.41,15.62,LILAC],
    [BOX,13.08,36.73,2.72,4.17,18.30,BLUE],
    [BOX,4.97,42.57,2.78,3.23,4.82,SAGE],
  ]
  // Geometry and local paint are anchored in the street, not swapped by the active question.
  const COOL_START = 16, CLAY_START = 28, TOWER_START = 42, SUN_START = 59
  const AIR = [6,7,8], TERRACOTTA = [9,10,11], VIOLET = [12,13,14], SUNLIT = [15,16,17]
  const LATE_DISTRICT_START = 70
  const DISTRICT_SPAN = 11.6
  const laterDistricts = [
    { near: CYLINDER, far: BOX, palette: AIR, height: 3.8, rise: .52 },
    { near: PYRAMID, far: BOX, palette: TERRACOTTA, height: 4.9, rise: .64 },
    { near: BOX, far: BOX, palette: VIOLET, height: 6.5, rise: .83 },
    { near: BOX, far: CYLINDER, palette: [BLUSH, ROSE, PEACH], height: 2.7, rise: .35 },
  ]


  for (const body of buildings) {
    const [,x,z,width,depth] = body
    if (z < COOL_START) continue
    const front = Math.abs(x) < 11
    const vary = Math.abs(Math.round(z+x)) % 3
    if (z < CLAY_START) {
      body[6] = AIR[vary] ?? 6
      if (front) {
        body[0] = z < 22 || width > 4 ? CYLINDER : BOX
        body[4] = Math.min(width, depth)
        body[5] *= .86
      }
    } else if (z < TOWER_START) {
      body[6] = TERRACOTTA[vary] ?? 9
      if (front) {
        body[0] = width > 2.45 ? PYRAMID : BOX
        body[4] = depth
        body[5] *= .72
      }
    } else {
      body[6] = VIOLET[vary] ?? 12
      body[0] = BOX
      if (front) body[5] *= 1.5
    }
  }

  for (const sign of [-1,1]) {
    for(let i=0; i<24; i++) {
      const z = 46.5+i*5.8+(sign+1)*.86
      const k = (i*7+sign+20)%11
      if (z < SUN_START) {
        const width = 1.65 + k*.15
        buildings.push([BOX,sign*(3.52+width/2),z,width,width,7.8+k*.9,VIOLET[i%3] ?? 12])
        buildings.push([BOX,sign*10.4,z,3.8,4.1,14.2+(k*5)%9,VIOLET[(i+2)%3] ?? 12])
        continue
      }
      const width = 2.65 + k*.19
      const x = sign*(3.7+width/2+.24*(k%4))
      if (z >= LATE_DISTRICT_START) {
        const index = Math.floor((z-LATE_DISTRICT_START)/DISTRICT_SPAN)
        const district = laterDistricts[index % laterDistricts.length]
        if (district) {
          const colour = district.palette[(i+(sign > 0 ? 1 : 0))%3] ?? ROSE
          const farColour = district.palette[(i+2)%3] ?? colour
          const height = district.height+(k%4)*district.rise
          buildings.push([district.near,x,z,width,width,height,colour])
          buildings.push([district.far,sign*10.8,z,4.7,4.45,height+1.35+(k%3)*1.15,farColour])
          continue
        }
      }
      const colour = SUNLIT[(i + (sign > 0 ? 1 : 0))%3] ?? 15
      buildings.push([BOX,x,z,width,width,2.1+(k%4)*.43,colour])
      if (k%3 === 0) {
        // A second low tier gives the ochre frontage its stepped profile.
        const tier = width*.57
        buildings.push([BOX,x+sign*width*.16,z+width*.37,tier,tier,3.75+(k%4)*.48,colour])
      }
      buildings.push([k%4 === 2 ? CYLINDER : BOX,sign*10.8,z,4.7,4.45,5.25+(k*3)%7,SUNLIT[(i+2)%3] ?? 15])
    }
  }

  const firstPair = [rightCube,leftCube]
  const secondPair: Building[] = [
    [BOX,4.24,17.35,.74,.74,.74,6],
    [BOX,-4.92,19.10,1.08,1.08,1.08,7],
  ]
  const vertices: number[] = []
  const stride = 16
  const square: Pair[] = [[-1,-1],[1,-1],[1,1],[-1,1]]
  function circle(segments: number): Pair[] {
    return Array.from({ length: segments }, (_,i) => {
      const angle = 2*Math.PI*i/segments
      return [Math.sin(angle),-Math.cos(angle)]
    })
  }
  const nearCircle = circle(96)
  const farCircle = circle(36)
  // Number the outlines near to far, alternating sides independently of paint order.
  buildings.sort((a,b) => a[2]-b[2])
  let left = 0, right = 1
  const outlines = buildings.map(body => {
    const order = body[1] < 0 ? left : right
    if (body[1] < 0) left += 2
    else right += 2
    return { body, order }
  })

  function addBody({ body, order }: Outline) {
    const [kind,x,z,width,length,height,pigment] = body
    const ring = kind === CYLINDER ? (z >= LATE_DISTRICT_START ? farCircle : nearCircle) : square
    const delay = Math.min(.60, Math.max(0,(z-8)/55)) + (x>0 ? .05 : 0)
    const paint = pigment ?? (pigments[(order * 5 + Math.floor(order/3)) % pigments.length] ?? ROSE)
    const info = [kind,order,height,delay,x,z,width,paint]
    const center = z+length/2
    const push = (point: Triple,normal: Triple,uv: Pair) => vertices.push(...point,...normal,...uv,...info)
    const position = ([a,b]: Pair,y: number): Triple => [x+a*width/2,y,center+b*length/2]
    const cap = ([a,b]: Pair,up: boolean) => push(position([a,b],up ? height : 0), [0,up ? 1 : -1,0], [a*.5+.5,b*.5+.5])
    for(let i=0; i<ring.length; i++) {
      const a = ring[i], b = ring[(i+1)%ring.length]
      if (!a || !b) continue
      cap([0,0],false); cap(b,false); cap(a,false)
      if(kind !== PYRAMID) {
        cap([0,0],true); cap(a,true); cap(b,true)
      }
      const normal: Triple = [(a[0]+b[0])/2,kind===PYRAMID ? width/(2*height) : 0,(a[1]+b[1])/2]
      const side = (v: Pair,u: number,t: number) => push(position(v,t*height),kind===CYLINDER ? [v[0],0,v[1]] : normal,[u,t])
      side(a,0,0); side(b,1,0)
      if(kind===PYRAMID) {
        side([0,0],.5,1)
      } else {
        side(b,1,1); side(a,0,0); side(b,1,1); side(a,0,1)
      }
    }
  }

  for(const i of [0,1,2,0,2,3]) {
    const [x,z] = square[i] ?? [0,0]
    vertices.push(x*480,0,z>0 ? 360 : -10,0,1,0,x,z,0,0,0,0,0,0,0,0)
  }
  outlines.reverse().forEach(addBody)
  const streetCount = vertices.length/stride-6
  function extendCity(body: Building) {
    addBody({body,order:buildings.length+1})
    buildings.push(body)
  }
  secondPair.forEach(extendCity)
  const nextCount = vertices.length/stride-6
  // Side streets, visible from above the roofs.
  for (const sign of [-1,1]) {
    for (let row=0; row<6; row++) {
      for (let i=0; i<20; i++) {
        const k = (37*i+17*row+13*sign+29)%31
        const x = sign*(20.7+row*7+(k%4)*.36)
        const z = 12+i*7.7+row%2*3.1+(k%3)*.65
        const width = 3.75+k%5*.43
        const kind = k%7===1 ? PYRAMID : k%4===0 ? CYLINDER : BOX
        const height = 3.1+(k*k%19)*.65
        extendCity([kind,x,z,width,width,height,pigments[(i+3*row+k)%6] ?? ROSE])
      }
    }
  }
  const cityCount = vertices.length/stride-6
  const geometryBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, geometryBuffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
  let offset = 0
  for(const [index,size] of [3,3,2,4,4].entries()) {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride*4,offset*4)
    offset += size
  }

  function texture(unit: number, name: string) {
    gl.activeTexture(gl.TEXTURE0+unit)
    const map = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,map)
    gl.uniform1i(uniform(name),unit)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    return map
  }

  // Обе карты рассчитываются вне главного потока; при смене вопросов только переключается текстура.
  const shapes = buildings.map(([kind,x,z,width,length]) => ({ round: kind===CYLINDER, x, z, width, length }))
  const contactController = new AbortController()
  const maps = prepareContactMaps(shapes.slice(0,outlines.length), shapes, contactController.signal)
  const streetContacts = texture(1,'contactMap')
  const cityContacts = texture(1,'contactMap')
  let contactsReady = false
  function useContacts(wide: boolean) {
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D,wide ? cityContacts : streetContacts)
  }

  function draw(mode: number, start: number, size: number) {
    gl.uniform1i(pass, mode)
    gl.drawArrays(gl.TRIANGLES,start,size)
  }

  const sunMap = texture(0,'shadowMap')
  const sunBuffer = gl.createFramebuffer()
  function bakeSun(count: number) {
    const size = weak ? 1024 : 2048
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,sunMap)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
    gl.bindFramebuffer(gl.FRAMEBUFFER,sunBuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,sunMap,0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    gl.bindTexture(gl.TEXTURE_2D,null)
    gl.enable(gl.DEPTH_TEST)
    gl.viewport(0,0,size,size)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    draw(3,6,count)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.bindTexture(gl.TEXTURE_2D,sunMap)
    gl.viewport(0,0,canvas.width,canvas.height)
  }
  function makePaperTexture() {
    const size = 256
    const data = new Uint8Array(size*size*4)
    let seed = 739
    for (let i=0; i<data.length; i++) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
      data[i] = seed >>> 24
    }
    const map = texture(2,'fibres')
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    return map
  }

  const fibres = makePaperTexture()
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)

  function smooth(a: number,b: number,t: number) {
    const v = Math.max(0,Math.min(1,(t-a)/(b-a)))
    return v*v*(3-2*v)
  }
  // Stretch the last 1.5 s of the original dolly to 3 s, landing at the same viewpoint.
  function cameraTime(t: number) {
    const slowAt = 5, stopAt = 8
    if (t <= slowAt) return t
    const length = stopAt-slowAt
    const progress = Math.min(1,(t-slowAt)/length)
    return slowAt + length*progress*(1-.5*progress)
  }

  const idleDelay = CITY_IDLE_DELAY
  const turnDuration = 1.9
  const turnSpacing = 2.45
  function turnCube(pair: Building[],waiting: number,strength: number) {
    const elapsed = waiting-idleDelay
    const index = Math.floor(elapsed/turnSpacing)
    const phase = (elapsed-index*turnSpacing)/turnDuration
    const body = pair[index]
    if (!body || phase>=1) {
      gl.uniform4f(turn,1,0,1,0)
      return
    }
    const [,x,z,width] = body
    const angle = -Math.sign(x)*1.12*Math.sin(Math.PI*phase)**2*strength
    gl.uniform2f(pivot,x,z)
    gl.uniform4f(turn,Math.cos(angle),Math.sin(angle),width/2,1)
  }

  let extended: boolean | undefined
  let previous = -1
  let disposed = false
  let isStale = true
  let isFitted = false
  let lastTime = 0
  let lastWaiting = 0
  let lastStrength = 1
  let lastDolly = 0
  function render(t: number, waiting = 0, strength = 1, dollyOffset = 0) {
    if (disposed || gl.isContextLost() || !contactsReady) return
    if (isStale) fit()
    lastTime = t
    lastWaiting = waiting
    lastStrength = strength
    const dollyChanged = lastDolly !== dollyOffset
    lastDolly = dollyOffset
    const next = t>=CITY_ADVANCE_START
    const rise = smooth(CITY_ASCENT_START,CITY_ASCENT_END,t)
    const count = rise>0 ? cityCount : next ? nextCount : streetCount
    if (extended!==next) {
      extended = next
      useContacts(next)
      bakeSun(next ? nextCount : streetCount)
    }
    const idle = waiting>=idleDelay && waiting<idleDelay+2*turnSpacing
    const frame = t>=CITY_INTRO_SECONDS && !next ? CITY_INTRO_SECONDS : t
    if(previous === frame && !idle && !dollyChanged) return
    previous = idle ? -1 : frame
    turnCube(next ? secondPair : firstPair,waiting,strength)
    const tilt = 1-smooth(.52,3.26,t)
    const pitch = .685*tilt+.61*rise
    const dolly = cameraTime(t)
    const travel = Math.max(0,dolly-4.48)
    const z = -6.1 + .43*dolly + .98*(travel-.42*(1-Math.exp(-travel/.42)))*2
    const forward = 6.3*smooth(20.45,CITY_ADVANCE_END,t)+13.5*rise
    gl.uniform4f(camera,1.45+14.4*tilt+42*rise,z+forward+dollyOffset,Math.cos(pitch),Math.sin(pitch))
    gl.uniform1f(shift,.378*(1-tilt)*(1-rise))
    gl.uniform1f(time,t)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    draw(-1,0,6)
    draw(0,0,6)
    if(t<5.24) {
      gl.enable(gl.BLEND)
      draw(1,6,count)
      gl.disable(gl.BLEND)
    }
    if(t>=3) {
      gl.enable(gl.DEPTH_TEST)
      // Blend only the closest surface over the drawing, even when bodies overlap.
      gl.colorMask(false,false,false,false)
      draw(4,6,count)
      gl.colorMask(true,true,true,true)
      gl.depthFunc(gl.EQUAL)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      draw(2,6,count)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      gl.depthFunc(gl.LESS)
    }
  }
  const maxPixelRatio = weak ? WEAK_PIXEL_RATIO : MAX_PIXEL_RATIO
  // Смена размера стирает холст, поэтому ждёт отрисовки: иначе мелькает пустой кадр
  function resize() {
    isStale = true
  }

  function redraw() {
    render(lastTime, lastWaiting, lastStrength, lastDolly)
  }

  function fit() {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    isStale = false
    const dpr = Math.min(window.devicePixelRatio || 1, maxPixelRatio, Math.sqrt((weak ? WEAK_PIXELS : MAX_PIXELS)/(width*height)))
    const bufferWidth = Math.max(1, Math.round(width*dpr))
    const bufferHeight = Math.max(1, Math.round(height*dpr))
    if (canvas.width === bufferWidth && canvas.height === bufferHeight && isFitted) return
    isFitted = true
    canvas.width = bufferWidth
    canvas.height = bufferHeight
    const ratio = width/height
    gl.viewport(0, 0, bufferWidth, bufferHeight)
    gl.uniform2f(resolution, bufferWidth, bufferHeight)
    gl.uniform2f(projection, Math.min(1,REF_RATIO/ratio), Math.min(1,ratio/REF_RATIO))
    previous = -1
  }

  function dispose() {
    if (disposed) return
    disposed = true
    contactController.abort()
    gl.deleteTexture(streetContacts)
    gl.deleteTexture(cityContacts)
    gl.deleteTexture(sunMap)
    gl.deleteTexture(fibres)
    gl.deleteFramebuffer(sunBuffer)
    gl.deleteBuffer(geometryBuffer)
    gl.useProgram(null)
    gl.deleteProgram(program)
    if (!gl.isContextLost()) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }

  // Все стадии под обложкой; чтение ждёт всю очередь, а не каждый кадр отдельно.
  function rehearse() {
    for (const seconds of REHEARSAL) render(seconds)
    render(0)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  }

  const ready = maps.then(({ street, city }) => {
    if (disposed || gl.isContextLost()) return
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D,streetContacts)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,CONTACT_MAP_WIDTH,CONTACT_MAP_HEIGHT,0,gl.RED,gl.UNSIGNED_BYTE,street)
    gl.bindTexture(gl.TEXTURE_2D,cityContacts)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,CONTACT_MAP_WIDTH,CONTACT_MAP_HEIGHT,0,gl.RED,gl.UNSIGNED_BYTE,city)
    contactsReady = true
    redraw()
  })
  return { render, redraw, rehearse, resize, dispose, ready }
}
