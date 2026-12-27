import { describe, expect, it } from 'vitest'
import { cameraAt, project, type Vec3 } from './camera'
import {
  BUTTON, CRADLE, EVENTS, GRAVITY, LAMP, LAMP_START, LEVER, MAGNET, MECHANICS_INTRO_SECONDS, MECHANICS_SETTLED_SECONDS,
  INTRO_REST, PEGS, PIN, RAMP, ROLLER_RADIUS, ROLL_ACCELERATION, STOPPER, SWING_EVENTS, SWING_SECONDS, bobCenter, cradleX, otherRest, stateAt,
  swingAt, type MechanicsState,
} from './motion'

const STEP = 1 / 240
// Допуск перекрытия: меньше сотой доли радиуса шара, на экране не видно
const TOLERANCE = 0.002
const TIMES = Array.from({ length: Math.ceil(MECHANICS_SETTLED_SECONDS / STEP) + 1 }, (_, index) => index * STEP)
const LAST = CRADLE.count - 1

type Point = { x: number; y: number }

function distanceToSegment(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const share = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(point.x - from.x - dx * share, point.y - from.y - dy * share)
}

function onRamp(along: number, above: number): Point {
  return {
    x: RAMP.x + along * Math.cos(RAMP.angle) + above * Math.sin(RAMP.angle),
    y: RAMP.y - along * Math.sin(RAMP.angle) + above * Math.cos(RAMP.angle),
  }
}

// Точка рычага: смещения от оси, пока он стоит вертикально
function onLever(angle: number, x: number, y: number): Point {
  return { x: LEVER.x + x * Math.cos(angle) + y * Math.sin(angle), y: LEVER.y - x * Math.sin(angle) + y * Math.cos(angle) }
}

const { paddleHeight } = LEVER
const magnet = { x: MAGNET.x - LEVER.x, y: MAGNET.y - LEVER.y }

function expectNoOverlap(state: MechanicsState, time: number) {
  const { roller, lever, bobs, button, pin } = state
  const balls = bobs.map((angle, index) => bobCenter(index, angle))
  balls.slice(1).forEach((ball, index) => {
    const neighbour = balls[index]!
    expect(Math.hypot(ball.x - neighbour.x, ball.y - neighbour.y)).toBeGreaterThanOrEqual(2 * CRADLE.radius - TOLERANCE)
  })
  const gaps = {
    roller: distanceToSegment(roller, onLever(lever, -LEVER.paddle, paddleHeight - 0.1), onLever(lever, -LEVER.paddle, paddleHeight + 0.1)) - ROLLER_RADIUS,
    pin: pin > 0 ? distanceToSegment(roller, onRamp(PIN.distance, 0), onRamp(PIN.distance, pin)) - ROLLER_RADIUS : 0,
    pegs: Math.hypot(PEGS.distance - ((roller.x - RAMP.x) * Math.cos(RAMP.angle) - (roller.y - RAMP.y) * Math.sin(RAMP.angle)), PEGS.z) - ROLLER_RADIUS - PEGS.radius,
    bar: distanceToSegment(balls[LAST]!, onLever(lever, -LEVER.halfWidth, 0), onLever(lever, -LEVER.halfWidth, LEVER.top)) - CRADLE.radius,
    magnet: distanceToSegment(balls[LAST]!, onLever(lever, magnet.x, magnet.y), onLever(lever, magnet.x + 0.1 * MAGNET.direction.x, magnet.y + 0.1 * MAGNET.direction.y)) - CRADLE.radius,
    stopper: distanceToSegment(STOPPER, onLever(lever, 0, 0), onLever(lever, 0, LEVER.top - LEVER.y)) - STOPPER.radius - LEVER.halfWidth,
    button: (BUTTON.x + button * BUTTON.direction.x - balls[0]!.x) * BUTTON.direction.x + (BUTTON.y + button * BUTTON.direction.y - balls[0]!.y) * BUTTON.direction.y - CRADLE.radius,
    // Шары и верх подвесов ниже стекла
    ramp: onRamp((cradleX(LAST) + 0.25 - RAMP.x) / Math.cos(RAMP.angle), -RAMP.thickness).y - CRADLE.pivotY,
  }
  for (const [name, gap] of Object.entries(gaps)) expect(gap, `${name}, ${time.toFixed(3)} с`).toBeGreaterThanOrEqual(-TOLERANCE)
}

describe('«Механика»: движение цепочки', () => {
  it('шар катится по плоскости без проскальзывания с ускорением 5/7·g·sinθ', () => {
    expect(ROLL_ACCELERATION).toBeCloseTo((5 / 7) * GRAVITY * Math.sin(RAMP.angle), 10)
    const start = stateAt(0).roller
    for (const time of [0.8, 1.5, 2.4, 3.4]) {
      const { x, y, angle } = stateAt(time).roller
      const path = Math.hypot(x - start.x, y - start.y)
      expect(path).toBeCloseTo((ROLL_ACCELERATION * (time - EVENTS.release) ** 2) / 2, 6)
      expect(angle * ROLLER_RADIUS).toBeCloseTo(path, 6)
    }
  })

  it('шар всё время касается плоскости', () => {
    for (const time of TIMES) {
      const { x, y } = stateAt(time).roller
      const surface = onRamp(0, 0)
      const above = (x - surface.x) * Math.sin(RAMP.angle) + (y - surface.y) * Math.cos(RAMP.angle)
      expect(above).toBeCloseTo(ROLLER_RADIUS, 6)
    }
  })

  it('события идут цепочкой, каждое следующее после предыдущего', () => {
    const order = [EVENTS.release, EVENTS.leverHit, EVENTS.strike, EVENTS.switchTouch, EVENTS.switchClosed, LAMP_START, MECHANICS_INTRO_SECONDS, MECHANICS_SETTLED_SECONDS]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(EVENTS.leverStop).toBeGreaterThan(EVENTS.leverHit)
    expect(MECHANICS_INTRO_SECONDS).toBeGreaterThanOrEqual(6)
    expect(MECHANICS_SETTLED_SECONDS).toBeLessThanOrEqual(10)
  })

  it('механизмы стоят, пока до них не дошёл удар', () => {
    const before = (time: number) => stateAt(time - STEP)
    expect(before(EVENTS.release).roller).toEqual(stateAt(0).roller)
    expect(before(EVENTS.leverHit).lever).toBe(0)
    expect(before(EVENTS.leverHit).bobs).toEqual(stateAt(0).bobs)
    expect(before(EVENTS.strike).bobs.slice(0, LAST)).toEqual(Array.from({ length: LAST }, () => 0))
    expect(before(EVENTS.switchTouch).button).toBe(0)
    expect(before(EVENTS.switchClosed).rise).toBe(0)
    expect(stateAt(EVENTS.switchClosed + 0.05).rise).toBeGreaterThan(0)
  })

  it('положение без скачков, скорость меняется рывком только при ударе', () => {
    const hits = [EVENTS.leverHit, EVENTS.rollerStop, EVENTS.strike, EVENTS.switchTouch]
    const values = (time: number) => {
      const { roller, lever, bobs, button } = stateAt(time)
      return [roller.x, roller.y, lever * paddleHeight, ...bobs.map((angle) => angle * CRADLE.length), button]
    }
    for (const time of TIMES.slice(1, -1)) {
      const previous = values(time - STEP)
      const now = values(time)
      const next = values(time + STEP)
      now.forEach((value, index) => expect(Math.abs(value - previous[index]!)).toBeLessThan(0.025))
      if (hits.some((hit) => Math.abs(hit - time) <= 2 * STEP)) continue
      now.forEach((value, index) => {
        // Рычаг стучит об упор несколько раз подряд
        if (index === 2 && time > EVENTS.leverHit) return
        expect(Math.abs(next[index]! - 2 * value + previous[index]!) / STEP).toBeLessThan(0.2)
      })
    }
  })

  it('энергия шаров маятника не растёт', () => {
    const energy = (time: number) => {
      const now = stateAt(time).bobs
      const next = stateAt(time + STEP).bobs
      return now.reduce((sum, angle, index) => {
        const speed = ((next[index]! - angle) / STEP) * CRADLE.length
        return sum + speed ** 2 / 2 + GRAVITY * CRADLE.length * (1 - Math.cos((angle + next[index]!) / 2))
      }, 0)
    }
    const lifted = energy(0)
    for (const time of TIMES.slice(0, -1)) expect(energy(time)).toBeLessThanOrEqual(lifted * 1.005)
    expect(energy(EVENTS.strike + 0.1)).toBeGreaterThan(lifted * 0.9)
  })

  it('тела не проходят друг сквозь друга', () => {
    for (const time of TIMES) expectNoOverlap(stateAt(time), time)
  })

  it('к концу всё в покое: рендер можно остановить', () => {
    const settled = stateAt(MECHANICS_SETTLED_SECONDS)
    expect(stateAt(MECHANICS_SETTLED_SECONDS + 5)).toEqual(settled)
    const before = stateAt(MECHANICS_SETTLED_SECONDS - 0.1)
    settled.bobs.forEach((angle, index) => expect(angle).toBeCloseTo(before.bobs[index]!, 5))
    expect(settled.lamp).toBe(1)
  })
})

describe('«Механика»: ход маятника при смене вопроса', () => {
  const SWING_TIMES = Array.from({ length: Math.ceil(SWING_SECONDS / STEP) + 1 }, (_, index) => index * STEP)
  const onMagnet = otherRest(INTRO_REST)
  const onButton = otherRest(onMagnet)
  const SWINGS = [['после интро к магниту', INTRO_REST], ['к кнопке', onMagnet], ['снова к магниту', onButton]] as const

  function expectClose(a: MechanicsState, b: MechanicsState) {
    const values = ({ roller, lever, bobs, button, lamp }: MechanicsState) => [roller.x, roller.y, lever, ...bobs, button, lamp]
    values(a).forEach((value, index) => expect(value).toBeCloseTo(values(b)[index]!, 4))
  }

  it('первый ход начинается там, где закончилось интро, каждый следующий — где закончился прошлый', () => {
    expectClose(swingAt(INTRO_REST, 0), stateAt(MECHANICS_SETTLED_SECONDS))
    expectClose(swingAt(onMagnet, 0), swingAt(INTRO_REST, SWING_SECONDS))
    expectClose(swingAt(onButton, 0), swingAt(onMagnet, SWING_SECONDS))
    expectClose(swingAt(onMagnet, 0), swingAt(onButton, SWING_SECONDS))
  })

  it.each(SWINGS)('%s: без пересечений, скачков и движения большого шара', (_name, from) => {
    const { roller } = stateAt(MECHANICS_SETTLED_SECONDS)
    let previous = swingAt(from, 0)
    for (const time of SWING_TIMES) {
      const state = swingAt(from, time)
      expectNoOverlap(state, time)
      expect(state.roller).toEqual(roller)
      state.bobs.forEach((angle, index) => expect(Math.abs(angle - previous.bobs[index]!) * CRADLE.length).toBeLessThan(0.02))
      expect(Math.abs(state.lever - previous.lever)).toBeLessThan(0.02)
      expect(Math.abs(state.lamp - previous.lamp)).toBeLessThan(0.01)
      previous = state
    }
  })

  it.each(SWINGS)('%s: энергия растёт только от толчка кнопки, при ударе теряется', (_name, from) => {
    const energy = (time: number) => {
      const now = swingAt(from, time).bobs
      const next = swingAt(from, time + STEP).bobs
      return now.reduce((sum, angle, index) => {
        const speed = ((next[index]! - angle) / STEP) * CRADLE.length
        return sum + speed ** 2 / 2 + GRAVITY * CRADLE.length * (1 - Math.cos((angle + next[index]!) / 2))
      }, 0)
    }
    const { strike, arrival } = from.side === 'button' ? SWING_EVENTS.magnet : SWING_EVENTS.button
    const start = energy(strike - 0.1)
    for (let time = strike - 0.3; time < strike - STEP; time += STEP) expect(energy(time) / start).toBeCloseTo(1, 2)
    for (let time = strike + STEP; time < arrival - STEP; time += STEP) expect(energy(time) / start).toBeCloseTo(0.97 ** 2, 2)
  })

  it('после отпускания кнопки лампа гаснет, при возврате свет сначала проходит по проводу', () => {
    const released = swingAt(INTRO_REST, SWING_EVENTS.magnet.strike)
    expect(released.button).toBe(0)
    expect(released.rise).toBe(0)
    expect(released.lamp).toBeGreaterThan(0)
    expect(released.lamp).toBeLessThan(1)
    expect(swingAt(INTRO_REST, SWING_EVENTS.magnet.arrival).lamp).toBe(0)

    const frames = SWING_TIMES.map(time => swingAt(onMagnet, time))
    const pulse = frames.find(frame => frame.rise > 0 && frame.rise < 1)
    expect(pulse?.button).toBeGreaterThan(0)
    expect(pulse?.lamp).toBe(0)
    expect(frames.every(frame => frame.lamp === 0 || frame.rise === 1)).toBe(true)
    expect(frames.every(frame => frame.button > 0 || frame.rise === 0)).toBe(true)
  })

  it('ход укладывается в 1,5–2 секунды, лампа гаснет у магнита и загорается у кнопки', () => {
    expect(SWING_SECONDS).toBeGreaterThanOrEqual(1.5)
    expect(SWING_SECONDS).toBeLessThanOrEqual(2)
    for (const { arrival } of Object.values(SWING_EVENTS)) expect(arrival).toBeLessThan(SWING_SECONDS - 0.2)
    expect(swingAt(INTRO_REST, SWING_SECONDS).lamp).toBe(0)
    expect(swingAt(onMagnet, SWING_SECONDS).lamp).toBe(1)
  })
})

describe('«Механика»: камера', () => {
  // Окно проигрывателя: телефон, планшет 4:3, компьютер 16:9, телефон на боку
  const KEY_POINTS: Vec3[] = [
    [LAMP.x - LAMP.radius, LAMP.y, 0],
    [LAMP.x, LAMP.y + LAMP.radius, 0],
    [LAMP.x, 0, 0],
    [LEVER.x + 0.54, 0, 0],
    [cradleX(0), CRADLE.pivotY - CRADLE.length - CRADLE.radius, 0],
    [cradleX(LAST), CRADLE.pivotY - CRADLE.length - CRADLE.radius, 0],
  ]

  function chain(time: number): Record<'roller' | 'lever' | 'first' | 'last', Vec3> {
    const { roller, lever, bobs } = stateAt(time)
    const top = onLever(lever, 0, LEVER.top - LEVER.y)
    const first = bobCenter(LAST, bobs[LAST]!)
    const last = bobCenter(0, bobs[0]!)
    return { roller: [roller.x, roller.y + ROLLER_RADIUS, 0], lever: [top.x, top.y, 0], first: [first.x, first.y, 0], last: [last.x, last.y, 0] }
  }

  function expectVisible(time: number, aspect: number, points: Vec3[]) {
    const camera = cameraAt(time, aspect)
    for (const point of points) {
      const { x, y } = project(camera, point)
      expect(Math.max(Math.abs(x), Math.abs(y)), `точка ${point.join(', ')}, ${time.toFixed(2)} с`).toBeLessThan(0.98)
    }
  }

  it.each([375 / 812, 375 / 748, 4 / 3, 844 / 390, 667 / 375 + 0.3])('при пропорциях %f вся цепочка в кадре', (aspect) => {
    for (const time of TIMES) {
      if (aspect < 1 && time > LAMP_START) break
      expectVisible(time, aspect, [...KEY_POINTS, ...Object.values(chain(time))])
    }
  })

  it('на 16:9 в кадре работающий механизм, в финале — вся цепочка', () => {
    for (const time of TIMES) {
      const { roller, lever, first, last } = chain(time)
      if (time < EVENTS.leverHit) expectVisible(time, 16 / 9, [roller])
      else if (time < EVENTS.strike) expectVisible(time, 16 / 9, [lever, first])
      else expectVisible(time, 16 / 9, [first, last])
      if (time > EVENTS.switchClosed) expectVisible(time, 16 / 9, KEY_POINTS.slice(0, 2))
    }
    expectVisible(MECHANICS_SETTLED_SECONDS, 16 / 9, [...KEY_POINTS, ...Object.values(chain(MECHANICS_SETTLED_SECONDS))])
  })

  it('на вертикальном телефоне в финале лампа выше карточки', () => {
    const { x, y } = project(cameraAt(MECHANICS_SETTLED_SECONDS, 375 / 812), [LAMP.x, LAMP.y, 0])
    expect(Math.abs(x)).toBeLessThan(0.95)
    expect(y).toBeGreaterThan(0.45)
    expect(y).toBeLessThan(0.85)
  })
})
