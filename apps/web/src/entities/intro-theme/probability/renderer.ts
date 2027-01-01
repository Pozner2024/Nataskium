import type { IntroThemeTone } from '../types'
import { DICE_FRAGMENT, DICE_VERTEX } from './shaders'
import { loadImage } from '../stage/loadImage'
import { isPhoneScreen } from '../stage/phone'
import { isWeakGraphics } from '../stage/weakGraphics'
import { withTimeout } from '../withTimeout'
import stoneAtlasUrl from './probability-stone-atlas.webp'

export const PROBABILITY_INTRO_SECONDS = 9.2

const REFERENCE_WIDTH = 2720
const REFERENCE_HEIGHT = 1530
const MAX_DRAW_PIXELS = 1_300_000
const MAX_PIXEL_RATIO = 1.5
const WEAK_PIXEL_RATIO = 1
// Столько медленных кадров подряд — картинка становится легче. Покой между сценами — один длинный промежуток, он не считается
const SLOW_FRAME_SECONDS = 1 / 24
const SLOW_FRAMES = 4
const SCALE_STEP = 0.8
const LOWEST_SCALE = 0.5
// Слои программы shaders.ts в порядке отрисовки; отражения есть только на тёмном столе
const FLOOR = 0
const SHADOW = 1
const DICE = 2
const REFLECTION = 3
const LAYER_NAMES = { [FLOOR]: 'floor', [SHADOW]: 'shadow', [DICE]: 'dice', [REFLECTION]: 'reflection' }
const NARROW_STAGE_RATIO = 0.9
const COMPACT_STAGE_RATIO = 1.26

type Point = [number, number]
type Axis = [number, number, number]
type Matrix = [number, number, number, number, number, number, number, number, number]
type Die = {
  x: number
  y: number
  white: boolean
  scale: number
  impact: number
  flight: number
  drop: number
  target: Point
  variation: number
  direction: number
  beat: number
  axis: Axis
  turn: number
  bounce: number
  rebound: number
  height: number
}
type Pose = { item: Die; height: number; matrix: Matrix; tilt: number; x: number; y: number; size: number }
type ProbabilityRenderer = { ready: Promise<void>; draw: (seconds: number) => void; resize: () => void; dispose: () => void }

// Reference positions and timing from the approved composition.
const rows: readonly [number, number, number[]][] = [
  [-179,207,[462,1061,1661,2258]],
  [-23,212,[121,741,1361,1981,2601]],
  [142,222,[408,1043,1679,2312]],
  [318,232,[58,706,1361,2017,2661]],
  [509,243,[357,1019,1701,2363]],
  [719,253,[-12,674,1360,2046,2732]],
  [945,262,[305,1010,1708,2413]],
  [1190,271,[-87,637,1359,2081,2805]],
  [1466,284,[246,989,1728,2472]]
]
const border: readonly Point[][] = [
  [[409,32],[958,10],[1630,-28],[2407,24]],
  [[96,115],[645,104],[1271,41],[1981,81],[2654,140]],
  [[264,249],[882,149],[1781,131],[2298,190]],
  [[26,395],[252,374],[1480,112],[2488,363],[2723,463]],
  [[220,507],[174,686],[2498,597],[2734,703]],
  [[55,755],[213,904],[1200,1483],[2504,832],[2715,946]],
  [[64,1070],[224,1235],[2508,1084],[2730,1210]],
  [[23,1415],[642,1430],[1517,1500],[2090,1418],[2521,1355]],
  [[400,1490],[936,1495],[1766,1544],[2295,1520]]
]

const timing = {
  firstDrop: .5, firstHit: 1, wave: 1.3, pullback: 2.8, hold: 3.5,
  flipStart: 4, beat: .5, turn: .4, landing: .15,
  leanLeft: 6, leanRight: 6.4, leanDuration: .32, returnJump: 7, scatter: 8,
}
const quietSpans = [
  [0, timing.firstDrop],
  [timing.hold, timing.flipStart],
  [timing.flipStart + 2 * timing.beat + timing.turn + timing.landing, timing.leanLeft],
  [timing.leanLeft + timing.leanDuration, timing.leanRight],
  [timing.leanRight + timing.leanDuration, timing.returnJump],
  [timing.returnJump + timing.turn + timing.landing, timing.scatter],
] as const

function visualTime(seconds: number): number {
  const time = Math.min(PROBABILITY_INTRO_SECONDS, Math.max(0, seconds))
  // While all poses and the camera are still, keep the already rendered frame.
  for (const [from, until] of quietSpans) {
    if (time >= from && time < until) return from
  }
  return time
}

const initialZoom = 1.075
const flipHeight = 1
const quarterTurn = Math.PI / 2
const cornerRadius = .14
const halfFlat = .5 - cornerRadius
const lens = 8050
const verticalProjection = .8181534
const depthProjection = .575
const centreY = REFERENCE_HEIGHT / 2
const clampUnit = (value: number) => Math.max(0, Math.min(1, value))
const smooth = (value: number) => value * value * (3 - 2 * value)

function makeDice(width: number): Die[] {
  const centreX = width / 2
  const aspect = width / REFERENCE_HEIGHT
  const density = Math.min(1, width / REFERENCE_WIDTH)
  const narrow = aspect < NARROW_STAGE_RATIO
  const compact = aspect < COMPACT_STAGE_RATIO
  const scaleFactor = narrow ? .66 : Math.min(1, .63 + density*.37)
  return rows.flatMap(([y,size,xs],row) => xs.flatMap((originalX,col) => {
    const white = originalX === REFERENCE_WIDTH / 2
    const centreColumn = xs.length % 2 !== 0 && col === Math.floor(xs.length/2)
    if (compact && !white && (col === 0 || col === xs.length - 1)) return []
    if (narrow && !white && centreColumn) return []
    const refX = (originalX / REFERENCE_WIDTH - .5)
    const x = centreX + refX*width*(compact ? 1.65 : 1)
    const dx = col*2 - (xs.length-1)
    const dz = row - 5
    const radius = Math.hypot(dx,dz)
    const variation = ((row*17+col*13)%23)/23
    const ring = clampUnit((radius-Math.SQRT2)/(Math.sqrt(34)-Math.SQRT2))
    const impact = white ? timing.firstHit : timing.wave + .5 + ring + .09*Math.sin(Math.PI*ring)
    const flight = timing.firstHit - timing.firstDrop
    const scale = (white ? 258 : size)*1.012*scaleFactor
    const frameTop = centreY * (1-1/initialZoom)
    const fallProjection = verticalProjection + (centreY-frameTop)/lens*depthProjection
    const drop = Math.max(2.2,((y-frameTop)/scale + (white ? 1.18 : 1.15))/fallProjection)
    const direction = (row+col)%2 ? -1 : 1
    const axis: Axis = white ? [.82,.43,-.38] : [dx*.24+.21, direction*.65, dz*.29-.32]
    const length = Math.hypot(...axis)
    const [targetX,targetY] = border[row]?.[col] ?? [originalX,y]
    const isTop = row < 3 || (row === 3 && centreColumn)
    const isBottom = row > 6 || white
    const isLeft = refX < 0
    const edge = isLeft ? .08 : .92
    let target: Point = [targetX*width/REFERENCE_WIDTH, targetY]
    if (compact && !isTop && !isBottom) {
      target = [width*edge + direction*12, 405+(row-3)*219+direction*(narrow ? 24 : 50)]
    }
    if (narrow && isTop) {
      const inner = row === 1
      const lane = inner ? .38 : row === 0 ? .18 : .14
      target = [width*(isLeft ? lane : 1-lane), 55 + row*91 + direction*12]
    }
    if (narrow && isBottom) {
      const lane = row === 7 ? .18 : .34
      target = white ? [width*.5, REFERENCE_HEIGHT*.875]
        : [width*(isLeft ? lane : 1-lane), 1380+(row-7)*97+direction*15]
    }
    return [{
      x, y, white, scale, impact, flight, drop, target, variation, direction,
      beat: white ? 2 : (row+col)%2,
      axis: [axis[0]/length, axis[1]/length, axis[2]/length],
      turn: white ? 2.46 : direction*(1.12+variation*1.65),
      bounce: 1,
      rebound: white ? .187 : .145 + variation*.072,
      height: white ? .16 : .085 + variation*.105,
    }]
  }))
}

type Layer = { pass: number; program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }

function reportFailure(gl: WebGL2RenderingContext, program: WebGLProgram | null, tone: IntroThemeTone, layer: string) {
  const label = `[probability-${tone}] ${layer}`
  if (!program) return console.warn(label, 'WebGL createProgram failed')
  const logs = [gl.getProgramInfoLog(program)]
  for (const shader of gl.getAttachedShaders(program) ?? []) {
    const message = gl.getShaderInfoLog(shader)
    if (!message) continue
    const stage = gl.getShaderParameter(shader, gl.SHADER_TYPE) === gl.VERTEX_SHADER ? 'vertex' : 'fragment'
    logs.push(`${stage}\n${message}`)
  }
  console.warn(label, logs.filter(Boolean).join('\n') || 'WebGL link failed without a driver log')
}

// Сборку всех слоёв начинаем сразу, ошибки читаем потом: так видеокарта готовит их одновременно
function createLayers(gl: WebGL2RenderingContext, tone: IntroThemeTone, isWeak: boolean, flags: readonly string[]): Layer[] | null {
  const passes = tone === 'dark' ? [FLOOR, REFLECTION, SHADOW, DICE] as const : [FLOOR, SHADOW, DICE] as const
  const programs = passes.map((pass) => {
    const program = gl.createProgram()
    const defines = [`PASS ${pass}`, `DARK_THEME ${tone === 'dark' ? 1 : 0}`, ...flags].map((flag) => `#define ${flag}\n`).join('')
    const shaders = ([[gl.VERTEX_SHADER, DICE_VERTEX], [gl.FRAGMENT_SHADER, DICE_FRAGMENT]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)
      if (!shader || !program) return shader
      gl.shaderSource(shader, source.replace('#version 300 es\n', `#version 300 es\n${defines}`))
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      return shader
    })
    if (program) gl.linkProgram(program)
    shaders.forEach((shader) => gl.deleteShader(shader))
    return { pass, program }
  })
  const layers: Layer[] = []
  let failed = false
  for (const { pass, program } of programs) {
    if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
      reportFailure(gl, program, tone, LAYER_NAMES[pass])
      gl.deleteProgram(program)
      // Без отражений на столе кубики и их тени по-прежнему видны.
      if (!isWeak || pass !== REFLECTION) failed = true
      continue
    }
    const places = new Map<string, WebGLUniformLocation | null>()
    layers.push({
      pass,
      program,
      at(name) {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name))
        return places.get(name)!
      },
    })
  }
  if (!failed) return layers
  layers.forEach(({ program }) => gl.deleteProgram(program))
  return null
}

export function createProbabilityRenderer(canvas: HTMLCanvasElement, tone: IntroThemeTone): ProbabilityRenderer | null {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!context) {
    console.warn(`[probability-${tone}] WebGL2 unavailable`)
    return null
  }
  const gl = context
  const stoneTexture = tone === 'dark' ? gl.createTexture() : null
  const isWeak = isWeakGraphics(gl)
  const layers = createLayers(gl, tone, isWeak, [
    ...(stoneTexture ? ['STONE_ATLAS'] : []),
    ...(isWeak || isPhoneScreen() ? ['SHADE_ONCE'] : []),
  ])
  if (!layers) {
    gl.deleteTexture(stoneTexture)
    return null
  }
  const maxPixelRatio = isWeak ? WEAK_PIXEL_RATIO : MAX_PIXEL_RATIO
  let scale = 1
  let slowFrames = 0
  let logicalWidth = REFERENCE_WIDTH
  let centreX = logicalWidth/2
  let dice = makeDice(logicalWidth)
  let lastTime = -1
  let disposed = false

  eachLayer(({ at }) => {
    if (stoneTexture) gl.uniform1i(at('stoneAtlas'), 0)
  })
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  const stoneLoad = stoneTexture ? new AbortController() : null
  let ready = Promise.resolve()
  if (stoneTexture && stoneLoad) {
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, stoneTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
    ready = withTimeout(loadImage(stoneAtlasUrl, stoneLoad.signal)).then((image) => {
      if (disposed || gl.isContextLost()) return
      gl.bindTexture(gl.TEXTURE_2D, stoneTexture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
      eachLayer(({ at }) => gl.uniform1i(at('stoneReady'), 1))
      const seconds = Math.max(0,lastTime)
      lastTime = -1
      draw(seconds)
    }).catch(() => {
      // The procedural material remains visible if the network or texture decode fails.
      stoneLoad.abort()
    })
  }

  function eachLayer(set: (layer: Layer) => void) {
    for (const layer of layers!) {
      gl.useProgram(layer.program)
      set(layer)
    }
  }

  function rotationMatrix([x,y,z]: Axis, angle: number): Matrix {
    const c = Math.cos(angle), s = Math.sin(angle), k = 1-c
    return [
      c+x*x*k, y*x*k+z*s, z*x*k-y*s,
      x*y*k-z*s, c+y*y*k, z*y*k+x*s,
      x*z*k+y*s, y*z*k-x*s, c+z*z*k
    ]
  }

  // The local Z axis goes through the one. The right face rolls onto the top.
  function flipPose(item: Die, elapsed: number, reverse = false) {
    const progress = clampUnit(elapsed/timing.turn)
    const rebound = clampUnit((elapsed-timing.turn)/timing.landing)
    const rock = Math.sin(Math.PI*rebound)
    const turnAngle = quarterTurn * (.62*progress + .38*smooth(progress)) + .045*rock*item.bounce
    const angle = reverse ? quarterTurn - turnAngle : turnAngle
    const jump = (item.white ? .36 : .25)*4*progress*(1-progress)
    const height = flipHeight*(jump + .038*rock*item.bounce)
    return project(item, height, rotationMatrix([0,0,1],angle))
  }

  function whiteFinale(item: Die, time: number) {
    if (time >= timing.returnJump) return flipPose(item,time-timing.returnJump,true)
    const left = time < timing.leanRight
    const start = left ? timing.leanLeft : timing.leanRight
    const phase = clampUnit((time-start)/timing.leanDuration)
    const degrees = left ? 12 : 14
    const tilt = phase === 1 ? 0 : degrees*Math.PI/180 * Math.sin(Math.PI*phase)
    const c = Math.cos(tilt), s = Math.sin(tilt)
    // Roll around the left or right floor edge while retaining the previous quarter turn.
    const matrix: Matrix = left ? rotationMatrix([0,0,1],quarterTurn+tilt)
                        : [0,c,-s, -1,0,0, 0,s,c]
    return project(item,0,matrix,left ? tilt : -tilt)
  }

  function pose(item: Die, time: number) {
    if (time >= timing.scatter) return scatterPose(item,time-timing.scatter)
    if (item.white && time >= timing.leanLeft) return whiteFinale(item,time)
    if (time >= timing.flipStart) return flipPose(item,time-timing.flipStart-item.beat*timing.beat)
    const elapsed = time - item.impact
    if (elapsed < -item.flight) return null
    let height = 0, angle = 0
    if (elapsed < 0) {
      const progress = 1+elapsed/item.flight
      height = item.drop * (1-progress) * (1+.63*progress)
      angle = item.turn * (1-progress)
    } else {
      const phase = elapsed/item.rebound
      if (phase < 1) {
        height = 4*item.height*phase*(1-phase)
        angle = -.055*item.turn*Math.sin(Math.PI*phase)
      } else if (phase < 1.42) {
        const small = (phase-1)/.42
        height = .56*item.height*small*(1-small)
        angle = .015*item.turn*Math.sin(Math.PI*small)
      } else if (!item.white && elapsed < .63) {
        const settle = (elapsed - item.rebound*1.42)/(.63-item.rebound*1.42)
        angle = -.012*item.turn*Math.sin(3*Math.PI*settle)*(1-settle)**2
      }
    }
    if (elapsed >= 0) {
      height *= item.bounce
      angle *= item.bounce
    }
    return project(item, height, rotationMatrix(item.axis,angle))
  }

  function project(item: Die, height: number, matrix: Matrix, tilt = 0): Pose {
    // A tilted rounded box rests on its lowest corner without sinking into the floor.
    height += halfFlat*(Math.abs(matrix[1])+Math.abs(matrix[4])+Math.abs(matrix[7])-1) * (1-smooth(clampUnit(height/1.5)))
    const angle = Math.abs(tilt)
    const shift = (halfFlat*(1 + Math.sin(angle) - Math.cos(angle)) + cornerRadius*angle)*Math.SQRT1_2
    const depth = height*depthProjection - shift*verticalProjection
    const k = 1/(1-depth*item.scale/lens)
    const x = centreX + (item.x-centreX-Math.sign(tilt)*shift*item.scale)*k
    const y = centreY + (item.y-centreY-(height*verticalProjection+shift*depthProjection)*item.scale)*k
    return { item, height, matrix, tilt, x, y, size: item.scale*k }
  }

  function multiply(a: Matrix, b: Matrix): Matrix {
    function column(x: number, y: number, z: number): Axis {
      return [
        a[0]*x + a[3]*y + a[6]*z,
        a[1]*x + a[4]*y + a[7]*z,
        a[2]*x + a[5]*y + a[8]*z,
      ]
    }
    return [...column(b[0],b[1],b[2]), ...column(b[3],b[4],b[5]), ...column(b[6],b[7],b[8])]
  }

  function scatterPose(item: Die, elapsed: number) {
    const {target:[tx,ty], variation, direction, white} = item
    const dx = tx-item.x, dy = ty-item.y-item.scale*verticalProjection/2
    const distance = Math.max(1, Math.hypot(dx,dy))
    const delay = white ? 0 : .035 + .14*variation
    const flight = .44 + .00022*distance + .12*(1-variation)
    const age = Math.max(0,elapsed-delay)
    const t = clampUnit(age/flight)
    const settle = clampUnit((age-flight)/.18)
    const bounce = 4*settle*(1-settle)*item.bounce
    const travel = .955*(1-(1-t)**2) + .045*(1-(1-settle)**2)
    const arc = direction * Math.min(93,distance*.25)*4*t*(1-t)
    const size = item.scale*(1-(white ? .31 : .37)*smooth(t))
    const moving = {
      ...item, scale:size,
      x:item.x + dx*travel - arc*dy/distance,
      y:item.y + (ty-size*verticalProjection/2-item.y)*travel + arc*dx/distance
    }
    const turn = .55*t + .45*smooth(t)
    const yaw = direction*((.52+variation*1.6)*turn + .04*bounce)
    const axis: Axis = dx*dy > 0 ? [1,0,0] : [0,0,1]
    const roll = -Math.sign(dx)*((distance>480 ? 2 : 1)*quarterTurn*turn + .065*bounce)
    const start = rotationMatrix([0,0,1],white ? 0 : quarterTurn)
    const matrix = multiply(rotationMatrix([0,1,0],yaw),multiply(rotationMatrix(axis,roll),start))
    const height = (.23 + .28*variation + distance*.00044)*4*t*(1-t) + .073*bounce
    return project(moving,height,matrix)
  }


  function isOutsideView(x: number, y: number, size: number, halfWidth: number, up: number, down: number): boolean {
    return x+size*halfWidth < 0 || x-size*halfWidth > logicalWidth
      || y+size*down < 0 || y-size*up > REFERENCE_HEIGHT
  }

  function draw(seconds: number) {
    if (disposed || gl.isContextLost()) return
    const time = visualTime(seconds)
    if (lastTime === time) return
    watchSpeed(time)
    // Последний кадр остаётся фоном задания: он неподвижен, поэтому рисуется в полной чёткости
    if (time === PROBABILITY_INTRO_SECONDS && scale < 1) {
      scale = 1
      fit()
    }
    lastTime = time
    const pullback = clampUnit((time-timing.pullback)/(timing.hold-timing.pullback))
    const visible = dice.map(item => pose(item,time)).filter((candidate): candidate is Pose => candidate !== null)
    if (time >= timing.scatter) visible.sort((a,b) => a.item.y-b.item.y)
    // Reflections sit under the contact shadows and the solid dice.
    eachLayer(({ pass, at }) => {
      gl.uniform1f(at('zoom'), 1+(initialZoom-1)*(1-smooth(pullback)))
      if (pass === FLOOR) {
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        return
      }
      for (const {item,height,matrix,tilt,x,y,size} of visible) {
        if (pass === DICE && isOutsideView(x, y, size, 1.2, .56, 1.74)) continue
        if (pass === SHADOW) {
          if (height >= 2.15) continue
          // Bounds must match the shadow quad in shaders.ts, including the expanded airborne shadow.
          const padding = Math.min(2.2*height,1.8)/2
          const wide = tone === 'light'
          if (isOutsideView(item.x, item.y, item.scale, (wide ? 2.15 : 1.2)+padding, (wide ? 1.10 : .56)+padding, (wide ? 2.45 : 1.74)+padding)) continue
        }
        if (pass === REFLECTION && (height >= .48 || isOutsideView(x, y, size, 1.24, .12, 2.28))) continue
        if (pass === SHADOW) gl.uniform3f(at('die'),item.x,item.y,item.scale)
        else gl.uniform3f(at('die'),x,y,size)
        gl.uniform1f(at('lift'),height)
        gl.uniform1f(at('lean'),tilt)
        gl.uniform2f(at('anchor'),item.x,item.y)
        gl.uniformMatrix3fv(at('rotation'),false,matrix)
        gl.uniform1i(at('central'),item.white ? 1 : 0)
        gl.uniform1i(at('flipping'),time > timing.flipStart + item.beat*timing.beat ? 1 : 0)
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      }
    })
  }

  function watchSpeed(time: number) {
    if (lastTime < 0 || time < lastTime) return
    slowFrames = time-lastTime > SLOW_FRAME_SECONDS ? slowFrames+1 : 0
    if (slowFrames < SLOW_FRAMES || scale <= LOWEST_SCALE) return
    slowFrames = 0
    scale = Math.max(LOWEST_SCALE, scale*SCALE_STEP)
    fit()
  }

  // true — размер холста изменился, и кадр нужно нарисовать заново
  function fit(): boolean {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return false
    const dpr = Math.min(window.devicePixelRatio || 1, maxPixelRatio, Math.sqrt(MAX_DRAW_PIXELS/(width*height)))*scale
    const pixelWidth = Math.max(1, Math.round(width*dpr))
    const pixelHeight = Math.max(1, Math.round(height*dpr))
    const nextLogicalWidth = REFERENCE_HEIGHT*width/height
    if (logicalWidth === nextLogicalWidth && pixelWidth === canvas.width && pixelHeight === canvas.height && lastTime >= 0) return false
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    if (logicalWidth !== nextLogicalWidth) {
      logicalWidth = nextLogicalWidth
      centreX = logicalWidth/2
      dice = makeDice(logicalWidth)
    }
    gl.viewport(0, 0, pixelWidth, pixelHeight)
    eachLayer(({ at }) => {
      gl.uniform2f(at('resolution'), logicalWidth, REFERENCE_HEIGHT)
      gl.uniform2f(at('pixelsPerUnit'), pixelWidth/logicalWidth, pixelHeight/REFERENCE_HEIGHT)
    })
    return true
  }

  function resize() {
    if (disposed || gl.isContextLost() || !fit()) return
    const seconds = Math.max(0, lastTime)
    lastTime = -1
    draw(seconds)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    stoneLoad?.abort()
    gl.deleteTexture(stoneTexture)
    gl.useProgram(null)
    layers!.forEach(({ program }) => gl.deleteProgram(program))
  }

  resize()
  return { ready, draw, resize, dispose }
}
