// Движение цепочки как функция времени. Все тела лежат в плоскости z = 0, ось x вправо, y вверх.
// Один g на всю сцену: замедление для красоты одинаково у шара, рычага и маятника
export const GRAVITY = 8.5

export const ROLLER_RADIUS = 0.32
const SLOPE = (10 * Math.PI) / 180
const ROLL_LENGTH = 5.8
export const ROLL_ACCELERATION = (5 / 7) * GRAVITY * Math.sin(SLOPE)
// Центр шара в момент удара по площадке рычага
const HIT_CENTER = { x: 3.2, y: 3.5 }
// После удара шар докатывается до двух штырьков на конце плоскости
const CREEP_LENGTH = 0.08

export const RAMP = {
  angle: SLOPE,
  // Точка поверхности под шаром в момент удара
  x: HIT_CENTER.x - ROLLER_RADIUS * Math.sin(SLOPE),
  y: HIT_CENTER.y - ROLLER_RADIUS * Math.cos(SLOPE),
  // Расстояния вдоль плоскости от этой точки
  start: -ROLL_LENGTH - 0.46,
  notch: 0.17,
  end: CREEP_LENGTH + 0.4,
  thickness: 0.1,
  halfWidth: 0.38,
  notchHalfWidth: 0.09,
}

const PEG_RADIUS = 0.032
const PEG_Z = 0.21
export const PEGS = {
  radius: PEG_RADIUS,
  z: PEG_Z,
  distance: CREEP_LENGTH + Math.sqrt((ROLLER_RADIUS + PEG_RADIUS) ** 2 - PEG_Z ** 2),
}

const PIN_HEIGHT = 0.12
export const PIN = {
  height: PIN_HEIGHT,
  distance: -ROLL_LENGTH + Math.sqrt(ROLLER_RADIUS ** 2 - (ROLLER_RADIUS - PIN_HEIGHT) ** 2),
  radius: 0.026,
}
const PIN_ACCELERATION = 22

export const CRADLE = { count: 7, radius: 0.3, length: 1.6, pivotY: 2.15 }
const LIFT_ANGLE = (38 * Math.PI) / 180

const LEVER_Y = 0.18
const LEVER_ARM = HIT_CENTER.y - LEVER_Y
// paddleHeight — высота площадки над осью, по ней бьёт шар
export const LEVER = { x: 3.57, y: LEVER_Y, halfWidth: 0.042, paddle: 0.05, paddleHeight: LEVER_ARM, top: HIT_CENTER.y + 0.24, stopAngle: 0.2 }
// Шар и рычаг сталкиваются упруго не полностью; отношение — приведённая масса рычага к массе катящегося шара
const LEVER_RESTITUTION = 0.7
const LEVER_MASS_RATIO = 1.2
const LEVER_STOP_RESTITUTION = 0.2
// Доля g, которая валит рычаг: часть веса уравновешена у оси
const LEVER_TOPPLE = 0.35
// Центр тяжести рычага смещён к упору: он падает туда даже из вертикали
const LEVER_LEAN = 0.35
// Следующие отскоки от упора меньше пикселя
const LEVER_BOUNCES = 5

const CRADLE_TRANSFER = 0.97
const SWITCH_TOUCH_ANGLE = (31 * Math.PI) / 180
const SWITCH_CLOSED_ANGLE = (33.5 * Math.PI) / 180
// Магнитная защёлка кнопки гасит шар без отскока (критическое затухание)
const LATCH_RATE = 24
const SWAY_DAMPING = 1.3

const RELEASE_TIME = 0.4
const STEP = 1 / 1000

export function cradleX(index: number): number {
  return (index - (CRADLE.count - 1) / 2) * 2 * CRADLE.radius
}

export function bobCenter(index: number, angle: number) {
  return { x: cradleX(index) + CRADLE.length * Math.sin(angle), y: CRADLE.pivotY - CRADLE.length * Math.cos(angle) }
}

export const POST_X = -3.7
export const LAMP = { x: POST_X, y: 4.1, radius: 0.5 }

// Упор рычага: резиновый наконечник касается правой грани в крайнем положении
const STOP_RADIUS = 0.045
const STOP_HEIGHT = 0.75
export const STOPPER = {
  radius: STOP_RADIUS,
  x: LEVER.x + STOP_HEIGHT * Math.sin(LEVER.stopAngle) + (LEVER.halfWidth + STOP_RADIUS) * Math.cos(LEVER.stopAngle),
  y: LEVER.y + STOP_HEIGHT * Math.cos(LEVER.stopAngle) - (LEVER.halfWidth + STOP_RADIUS) * Math.sin(LEVER.stopAngle),
}

// Направление от поднятого шара к магниту на рычаге: по касательной к дуге
const liftedBob = bobCenter(CRADLE.count - 1, LIFT_ANGLE)
const magnetDirection = { x: Math.cos(LIFT_ANGLE), y: Math.sin(LIFT_ANGLE) }
export const MAGNET = {
  x: liftedBob.x + CRADLE.radius * magnetDirection.x,
  y: liftedBob.y + CRADLE.radius * magnetDirection.y,
  direction: magnetDirection,
}

// Кнопка смотрит навстречу последнему шару, ось — касательная к дуге в точке касания
const touchedBob = bobCenter(0, -SWITCH_TOUCH_ANGLE)
export const BUTTON = {
  direction: { x: -Math.cos(SWITCH_TOUCH_ANGLE), y: Math.sin(SWITCH_TOUCH_ANGLE) },
  x: touchedBob.x - CRADLE.radius * Math.cos(SWITCH_TOUCH_ANGLE),
  y: touchedBob.y + CRADLE.radius * Math.sin(SWITCH_TOUCH_ANGLE),
}

type Track = { angles: number[]; duration: number }

// Шаг фиксированный, поэтому результат одинаков на любом устройстве
function integrate(angle: number, speed: number, acceleration: (angle: number, speed: number) => number, done: (angle: number, time: number) => boolean) {
  const angles = [angle]
  let time = 0
  while (!done(angle, time)) {
    const middleSpeed = speed + (acceleration(angle, speed) * STEP) / 2
    angle += middleSpeed * STEP
    speed = middleSpeed + (acceleration(angle, middleSpeed) * STEP) / 2
    time += STEP
    angles.push(angle)
  }
  return { angles, duration: time, speed }
}

function sample({ angles, duration }: Track, time: number): number {
  const position = (Math.min(Math.max(time, 0), duration) / duration) * (angles.length - 1)
  const index = Math.min(Math.floor(position), angles.length - 2)
  const from = angles[index] ?? 0
  const to = angles[index + 1] ?? from
  return from + (to - from) * (position - index)
}

const pendulum = (angle: number) => -(GRAVITY / CRADLE.length) * Math.sin(angle)

const hitSpeed = Math.sqrt(2 * ROLL_ACCELERATION * ROLL_LENGTH)
const hitTime = RELEASE_TIME + hitSpeed / ROLL_ACCELERATION
const creepSpeed = (hitSpeed * (1 - LEVER_MASS_RATIO * LEVER_RESTITUTION)) / (1 + LEVER_MASS_RATIO)
const creepTime = (Math.sqrt(creepSpeed ** 2 + 2 * ROLL_ACCELERATION * CREEP_LENGTH) - creepSpeed) / ROLL_ACCELERATION

const firstSwing = integrate(LIFT_ANGLE, 0, pendulum, (angle) => angle <= 0)
const strikeSpeed = -firstSwing.speed
const lastSwing = integrate(0, CRADLE_TRANSFER * strikeSpeed, pendulum, (angle) => angle >= SWITCH_TOUCH_ANGLE)
// Остаток импульса уносят остальные шары, они покачиваются вместе
const swayRate = Math.sqrt(GRAVITY / CRADLE.length)

const strikeTime = hitTime + firstSwing.duration
const switchTime = strikeTime + lastSwing.duration
const latched = SWITCH_CLOSED_ANGLE - SWITCH_TOUCH_ANGLE
const CONTACT_CLOSE_SECONDS = 0.14

function buildLever() {
  const speed = (hitSpeed * (1 + LEVER_RESTITUTION)) / (1 + LEVER_MASS_RATIO) / LEVER_ARM
  const angles = [0]
  const stops: number[] = []
  let start = 0
  let angle = 0
  let velocity = speed
  while (stops.length < LEVER_BOUNCES) {
    const flight = integrate(angle, velocity, (value) => ((LEVER_TOPPLE * GRAVITY) / LEVER_ARM) * Math.sin(value + LEVER_LEAN), (value, time) => time > 0 && value >= LEVER.stopAngle)
    flight.angles[flight.angles.length - 1] = LEVER.stopAngle
    angles.push(...flight.angles.slice(1))
    start += flight.duration
    stops.push(hitTime + start)
    angle = LEVER.stopAngle
    velocity = -flight.speed * LEVER_STOP_RESTITUTION
  }
  return { track: { angles, duration: start }, stops }
}

const lever = buildLever()

export const EVENTS = {
  release: RELEASE_TIME,
  leverHit: hitTime,
  rollerStop: hitTime + creepTime,
  leverStop: lever.stops[0] ?? hitTime,
  strike: strikeTime,
  switchTouch: switchTime,
  switchClosed: switchTime + CONTACT_CLOSE_SECONDS,
}

const LIGHT_RISE_SECONDS = 0.42
const LAMP_WARM_SECONDS = 1.7
export const LAMP_START = EVENTS.switchClosed + LIGHT_RISE_SECONDS
// Карточка задания появляется, когда свет уже набран, а камера ещё доходит
export const MECHANICS_INTRO_SECONDS = 7.3
export const MECHANICS_SETTLED_SECONDS = 9

function rolled(time: number): number {
  if (time <= RELEASE_TIME) return 0
  if (time < hitTime) return (ROLL_ACCELERATION * (time - RELEASE_TIME) ** 2) / 2
  const after = Math.min(time - hitTime, creepTime)
  return ROLL_LENGTH + creepSpeed * after + (ROLL_ACCELERATION * after ** 2) / 2
}

function firstBob(time: number): number {
  if (time <= hitTime) return LIFT_ANGLE
  return time < strikeTime ? sample(firstSwing, time - hitTime) : packAngle(time)
}

// Остаточное качание ряда после удара. К концу отрезка сходит в ноль: сцена останавливается без рывка
function sway(after: number, speed: number, span: number): number {
  if (after <= 0 || after >= span) return 0
  const amplitude = ((1 - CRADLE_TRANSFER) * speed) / (CRADLE.count - 1) / swayRate
  return amplitude * Math.sin(swayRate * after) * Math.exp(-SWAY_DAMPING * after) * (1 - after / span) ** 2
}

function packAngle(time: number): number {
  // Вычитание, а не минус: до удара угол ровно 0, без −0
  return 0 - sway(time - strikeTime, strikeSpeed, MECHANICS_INTRO_SECONDS - strikeTime)
}

// Шар дошёл до кнопки и утапливает её
function latchAngle(after: number, speed: number): number {
  return SWITCH_CLOSED_ANGLE + (-latched + (speed - LATCH_RATE * latched) * after) * Math.exp(-LATCH_RATE * after)
}

function buttonTravel(angle: number): number {
  const { x, y } = bobCenter(0, angle)
  return Math.max(0, (x - touchedBob.x) * BUTTON.direction.x + (y - touchedBob.y) * BUTTON.direction.y)
}

function lastBob(time: number): number {
  if (time <= strikeTime) return 0
  if (time < switchTime) return -sample(lastSwing, time - strikeTime)
  return -latchAngle(time - switchTime, lastSwing.speed)
}

export function smooth(from: number, to: number, value: number): number {
  const progress = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return progress * progress * (3 - 2 * progress)
}

export type MechanicsState = {
  roller: { x: number; y: number; angle: number }
  // Насколько штифт выступает над плоскостью
  pin: number
  // Отклонение рычага вправо
  lever: number
  // Углы подвесов, вправо — плюс
  bobs: number[]
  // Ход кнопки вдоль её оси
  button: number
  // Свет: подъём по стойке и накал лампы, 0–1
  rise: number
  lamp: number
}

export function stateAt(time: number): MechanicsState {
  const distance = rolled(time)
  const along = distance - ROLL_LENGTH
  const last = lastBob(time)
  const pack = packAngle(time)
  return {
    roller: { x: HIT_CENTER.x + along * Math.cos(SLOPE), y: HIT_CENTER.y - along * Math.sin(SLOPE), angle: distance / ROLLER_RADIUS },
    pin: Math.max(-0.03, PIN.height - (PIN_ACCELERATION * Math.max(0, time - RELEASE_TIME) ** 2) / 2),
    lever: time <= hitTime ? 0 : sample(lever.track, time - hitTime),
    bobs: [last, ...Array.from({ length: CRADLE.count - 2 }, () => pack), firstBob(time)],
    button: buttonTravel(last),
    rise: smooth(EVENTS.switchClosed, LAMP_START, time),
    lamp: smooth(LAMP_START - 0.08, LAMP_START + LAMP_WARM_SECONDS, time),
  }
}

// Ход маятника при смене вопроса. Покой бывает двух видов: левый шар на кнопке или правый на магните рычага
export type MechanicsRest = { side: 'button' | 'magnet'; lever: number }
export const INTRO_REST: MechanicsRest = { side: 'button', lever: LEVER.stopAngle }
export const SWING_SECONDS = 1.9
const LAMP_COOL_SECONDS = 0.65
const SWING_PULSE_SECONDS = 0.15

// Пружина на оси возвращает рычаг, но не до вертикали: внизу плоскости уже лежит большой шар
const LEVER_HOME = 0.03
const LEVER_RETURN_RATE = 12
// Скорость, с которой шар касается магнита: почти в верхней точке
const CATCH_SPEED = 0.18

// Угол подвеса, при котором шар касается магнита на вернувшемся рычаге
function findCatchAngle(): number {
  const cos = Math.cos(LEVER_HOME)
  const sin = Math.sin(LEVER_HOME)
  const turn = (x: number, y: number) => ({ x: x * cos + y * sin, y: y * cos - x * sin })
  const face = turn(MAGNET.x - LEVER.x, MAGNET.y - LEVER.y)
  const normal = turn(MAGNET.direction.x, MAGNET.direction.y)
  let low = LIFT_ANGLE - 0.1
  let high = LIFT_ANGLE + 0.1
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2
    const ball = bobCenter(CRADLE.count - 1, middle)
    const gap = (LEVER.x + face.x - ball.x) * normal.x + (LEVER.y + face.y - ball.y) * normal.y - CRADLE.radius
    if (gap > 0) low = middle
    else high = middle
  }
  return low
}

const catchAngle = findCatchAngle()
// Удвоенная потенциальная энергия подвеса, выраженная через квадрат угловой скорости
const lift = (angle: number) => 2 * (GRAVITY / CRADLE.length) * (1 - Math.cos(angle))

// Обратно: кнопка толкает левый шар ровно настолько, чтобы правый долетел до магнита
const returnStrike = Math.sqrt(lift(catchAngle) + CATCH_SPEED ** 2) / CRADLE_TRANSFER
const pushSpeed = Math.sqrt(returnStrike ** 2 - lift(SWITCH_TOUCH_ANGLE))
const pushTime = (2 * latched) / pushSpeed
const leftFall = integrate(SWITCH_TOUCH_ANGLE, -pushSpeed, pendulum, (angle) => angle <= 0)
const rightRise = integrate(0, -leftFall.speed * CRADLE_TRANSFER, pendulum, (angle) => angle >= catchAngle)

// Вперёд: магнит отпускает правый шар, левый снова нажимает кнопку
const rightFall = integrate(catchAngle, 0, pendulum, (angle) => angle <= 0)
const leftRise = integrate(0, -rightFall.speed * CRADLE_TRANSFER, pendulum, (angle) => angle >= SWITCH_TOUCH_ANGLE)

// Моменты касаний: по ним звучат удары
export const SWING_EVENTS = {
  magnet: { strike: pushTime + leftFall.duration, arrival: pushTime + leftFall.duration + rightRise.duration },
  button: { strike: rightFall.duration, arrival: rightFall.duration + leftRise.duration },
}

export function otherRest({ side }: MechanicsRest): MechanicsRest {
  return { side: side === 'button' ? 'magnet' : 'button', lever: LEVER_HOME }
}

function towardsMagnet(time: number) {
  const { strike, arrival } = SWING_EVENTS.magnet
  const pack = sway(time - strike, -leftFall.speed, SWING_SECONDS - strike)
  let left = pack
  if (time < pushTime) left = -(SWITCH_CLOSED_ANGLE - (pushSpeed ** 2 / (4 * latched)) * time ** 2)
  else if (time < strike) left = -sample(leftFall, time - pushTime)
  let right = 0
  if (time >= arrival) right = catchAngle
  else if (time > strike) right = sample(rightRise, time - strike)
  return {
    left, right, pack,
    rise: time < pushTime ? 1 : 0,
    lamp: 1 - smooth(pushTime, pushTime + LAMP_COOL_SECONDS, time),
  }
}

// Короткий разогрев с плавным началом и концом и постоянной скоростью между ними.
function warmLamp(start: number, time: number): number {
  const edge = 0.05
  const duration = SWING_SECONDS - start
  const elapsed = Math.min(duration, Math.max(0, time - start))
  const slope = 1 / (duration - edge)
  if (elapsed < edge) return slope * elapsed ** 2 / (2 * edge)
  if (duration - elapsed < edge) return 1 - slope * (duration - elapsed) ** 2 / (2 * edge)
  return slope * (elapsed - edge / 2)
}

function towardsButton(time: number) {
  const { strike, arrival } = SWING_EVENTS.button
  const pack = -sway(time - strike, -rightFall.speed, SWING_SECONDS - strike)
  let left = 0
  if (time >= arrival) left = -latchAngle(time - arrival, leftRise.speed)
  else if (time > strike) left = -sample(leftRise, time - strike)
  const right = time < strike ? sample(rightFall, time) : pack
  const closed = arrival + CONTACT_CLOSE_SECONDS
  const lampStart = closed + SWING_PULSE_SECONDS
  return { left, right, pack, rise: smooth(closed, lampStart, time), lamp: warmLamp(lampStart, time) }
}

// Ход из положения покоя from в противоположное. После SWING_SECONDS сцена стоит
export function swingAt(from: MechanicsRest, time: number): MechanicsState {
  const { left, right, pack, rise, lamp } = from.side === 'button' ? towardsMagnet(time) : towardsButton(time)
  const returning = LEVER_RETURN_RATE * time
  return {
    ...stateAt(MECHANICS_SETTLED_SECONDS),
    lever: LEVER_HOME + (from.lever - LEVER_HOME) * (1 + returning) * Math.exp(-returning),
    bobs: [left, ...Array.from({ length: CRADLE.count - 2 }, () => pack), right],
    button: buttonTravel(left),
    rise,
    lamp,
  }
}
