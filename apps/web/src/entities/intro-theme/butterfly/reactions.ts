// Бабочки на странице во время игры: взмах на ответ, редкие взмахи в паузах, общий взлёт перед результатом.
// Кадры рисуются только во время движения
import { ALL_FIGURES, projectFigures, type Figure } from './figures'
import type { Film } from './film'
import { createRandom, mix } from './math'
import { motion } from './motion'
import { createWingLayer, type WingPose } from './wingLayer'

export type Reactions = {
  // До показа: снимает страницу, если размер окна изменился
  prepare: () => void
  // Интро закончилось: на холсте страница, бабочки оживают
  land: () => void
  answer: () => void
  finish: () => void
  reset: () => void
  resize: () => void
  dispose: () => void
}

type Flap = { index: number; start: number; isIdle: boolean }
type Launch = { start: number; carry: WingPose | null; isStill: boolean }

const ANSWER_MS = 635
const IDLE_MS = 1130
// Новый ответ посреди взмаха: крылья успевают сложиться обратно
const HANDOVER_MS = 72
const CARRY_MS = 140
const PAUSE_MS = 2150
const PAUSE_SPREAD_MS = 3150
const ROW_DELAY_MS = 340
const RIGHT_PAGE_DELAY_MS = 74
const LEFT_PAGE_FIGURES = 6
const RANDOM_SEED = 0x9e3779b9
const FADING = ['fold', 'flex', 'roll', 'pitch', 'color'] as const
const CARRIED = ['x', 'y', 'angle', 'scale', 'fold', 'flex', 'roll', 'pitch', 'lift', 'color'] as const

const { sin, cos, PI, min, max } = Math
const { ramp } = motion

function pulse(t: number, from: number, to: number): number {
  return t > from && t < to ? sin((PI * (t - from)) / (to - from)) ** 2 : 0
}

function rest(figure: Figure): WingPose {
  return { figure, x: figure.x, y: figure.y, angle: 0, scale: 1, fold: 0, flex: 0, roll: 0, pitch: 0, lift: 0, color: 0 }
}

function idleFlap(figure: Figure, t: number): WingPose {
  const open = pulse(t, 0, 1)
  return {
    ...rest(figure),
    fold: open * (0.51 + 0.12 * sin(figure.index)),
    flex: 0.08 * sin(t * PI * 2),
    roll: 0.035 * open,
    pitch: -0.08 * open,
    color: 0.37 * open,
  }
}

function answerFlap(figure: Figure, t: number): WingPose {
  const burst = pulse(t, 0, 0.45) + 0.84 * pulse(t, 0.38, 0.94)
  const air = pulse(t, 0, 1)
  return {
    figure,
    x: figure.x + 0.011 * figure.width * sin(t * PI * 2) * air,
    y: figure.y - air * min(19, figure.width * 0.072),
    angle: 0.055 * air * sin(t * PI * 2),
    scale: 1 + 0.037 * air,
    fold: 1.24 * burst,
    flex: 0.24 * sin(t * PI * 4) * sin(t * PI),
    roll: 0.08 * sin(t * PI * 2),
    pitch: -0.16 * air,
    lift: 0.43 * air,
    color: min(1, 0.77 * air + 0.57 * burst),
  }
}

// null — бабочка уже улетела за край
function ascent(figure: Figure, elapsed: number, width: number, height: number): WingPose | null {
  const i = figure.index
  const t = elapsed / (1.15 + (1.04 * figure.y) / height + 0.075 * (i % 3))
  if (t >= 1) return null
  const side = figure.x < width / 2 ? -1 : 1
  const airborne = ramp(elapsed, 0, 0.32)
  const beat = elapsed * (19.8 + (i % 5) * 1.14) + 0.51 * (sin(elapsed * 6.7 + i) - sin(i))
  const stroke = 0.5 - 0.5 * cos(beat)
  const glide = 1 - 0.41 * pulse(t, 0.37, 0.64)
  const drift = sin(t * PI * 2.3 + i * 2.43)
  const rise = t * t * (2.12 - 1.12 * t)
  const up = sin(PI * t)
  const distance = figure.y + figure.height * 0.68
  const clearance = max(0, min(figure.x, width - figure.x) / figure.width - 0.41)
  const arc = min(clearance, 0.1) * side
  return {
    figure,
    x: figure.x + figure.width * up * (arc + 0.095 * drift),
    y: figure.y - distance * rise - figure.height * airborne * (0.057 + 0.013 * sin(beat - 0.75)),
    angle: up * (0.22 * drift + 0.11 * side),
    scale: 1 + 0.044 * pulse(t, 0, 0.29) - 0.29 * ramp(t, 0.09, 0.89),
    fold: ramp(elapsed, 0, 0.105) * (0.04 + 1.18 * stroke * glide),
    flex: airborne * 0.24 * sin(beat) * glide,
    roll: airborne * (0.15 * drift + 0.08 * side),
    pitch: -0.23 * airborne,
    lift: ramp(elapsed, 0, 0.53),
    color: ramp(elapsed, 0, 0.24),
  }
}

function launchDelay(index: number): number {
  const row = Math.floor((index % LEFT_PAGE_FIGURES) / 2)
  return row * ROW_DELAY_MS + ((index * 71) % 213) + (index >= LEFT_PAGE_FIGURES ? RIGHT_PAGE_DELAY_MS : 0)
}

export function createReactions(film: Film, sprites: HTMLImageElement, card: () => DOMRect | null): Reactions {
  const { view } = film
  const layer = createWingLayer(film, sprites, ALL_FIGURES)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const random = createRandom(RANDOM_SEED)
  let width = 0
  let height = 0
  let figures: Figure[] = []
  let current: Flap | null = null
  let pending: Flap | null = null
  let launch: Launch | null = null
  let lastPose: WingPose | null = null
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let frame = 0
  let isLanded = false
  let isDisposed = false
  let deck: number[] = []
  let lastAnswer = -1
  let lastIdle = -1

  function choose(list: number[]): number | undefined {
    return list.length ? list[Math.floor(random() * list.length)] : undefined
  }

  // Прямоугольник карточки отсчитан от окна, бабочки — от холста
  function cardBox() {
    const box = card()
    if (!box) return null
    const { left, top } = view.getBoundingClientRect()
    return { left: box.left - left, right: box.right - left, top: box.top - top, bottom: box.bottom - top }
  }

  // Видимые бабочки, не закрытые карточкой; сначала те, что у внешних краёв страниц
  function edgeFigures(): number[] {
    const box = cardBox()
    const visible = figures.filter(({ x, y, width: w, height: h }) => {
      const dx = w * 0.2
      const dy = h * 0.16
      if (x < dx || x > width - dx || y < dy || y > height - dy) return false
      return !box || x + dx < box.left || x - dx > box.right || y + dy < box.top || y - dy > box.bottom
    })
    const outer = visible.filter(({ index }) => index % 2 === (index < LEFT_PAGE_FIGURES ? 0 : 1))
    return (outer.length >= 2 ? outer : visible).map(({ index }) => index)
  }

  // Колода: пока не взлетали все доступные, ни одна не повторяется
  function nextAnswer(ids: number[]): number {
    deck = deck.filter((id) => ids.includes(id))
    if (!deck.length) deck = [...ids]
    const fresh = deck.filter((id) => id !== lastAnswer)
    const index = choose(fresh.filter((id) => id !== current?.index)) ?? choose(fresh) ?? choose(deck) ?? ids[0]!
    deck = deck.filter((id) => id !== index)
    lastAnswer = index
    return index
  }

  function drawLaunch({ start, carry, isStill }: Launch, now: number): boolean {
    if (isStill) {
      layer.draw(ALL_FIGURES, [])
      return false
    }
    const age = max(0, now - start)
    let mask = 0
    const poses: WingPose[] = []
    for (const figure of figures) {
      const elapsed = age - launchDelay(figure.index)
      const isCarried = carry?.figure === figure
      if (elapsed < 0 && !isCarried) continue
      mask |= 1 << figure.index
      const pose = ascent(figure, max(0, elapsed) / 1000, width, height)
      if (!pose) continue
      // Задание закончилось посреди взмаха: поза плавно переходит во взлёт
      if (carry && isCarried && age < CARRY_MS) {
        const ease = ramp(age, 0, CARRY_MS)
        for (const key of CARRIED) pose[key] = mix(carry[key], pose[key], ease)
      }
      poses.push(pose)
    }
    layer.draw(mask, poses)
    return poses.length > 0 || mask !== ALL_FIGURES
  }

  function drawFlap({ index, start, isIdle }: Flap, now: number): boolean {
    const progress = max(0, now - start) / (isIdle ? IDLE_MS : ANSWER_MS)
    if (progress >= 1) return false
    const pose = (isIdle ? idleFlap : answerFlap)(figures[index]!, progress)
    if (pending) {
      const close = ramp(now, pending.start - HANDOVER_MS, pending.start)
      for (const key of FADING) pose[key] *= 1 - close
    }
    lastPose = pose
    layer.draw(1 << index, [pose])
    return true
  }

  // true — движение ещё идёт
  function draw(now: number): boolean {
    if (launch) return drawLaunch(launch, now)
    if (pending && now >= pending.start) {
      current = pending
      pending = null
    }
    if (current && drawFlap(current, now)) return true
    current = lastPose = null
    layer.draw(0, [])
    return pending !== null
  }

  function tick(now: number) {
    frame = 0
    if (isDisposed || document.hidden) return
    if (draw(now)) wake()
    else scheduleIdle()
  }

  function wake() {
    if (!frame && !isDisposed && !document.hidden) frame = requestAnimationFrame(tick)
  }

  function scheduleIdle() {
    if (isDisposed || idleTimer !== undefined || launch || document.hidden || reducedMotion.matches) return
    idleTimer = setTimeout(startIdle, PAUSE_MS + random() * PAUSE_SPREAD_MS)
  }

  function startIdle() {
    idleTimer = undefined
    const ids = edgeFigures()
    const others = ids.filter((id) => id !== lastIdle)
    const index = choose(others.filter((id) => id !== lastAnswer)) ?? choose(others) ?? choose(ids)
    if (index === undefined) return scheduleIdle()
    lastIdle = index
    current = { index, start: performance.now(), isIdle: true }
    wake()
  }

  function cancelIdle() {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }

  function stop() {
    cancelIdle()
    cancelAnimationFrame(frame)
    frame = 0
    current = pending = lastPose = null
  }

  function answer() {
    if (!isLanded || isDisposed || launch || reducedMotion.matches) return
    const ids = edgeFigures()
    if (!ids.length) return
    cancelIdle()
    const flap: Flap = { index: nextAnswer(ids), start: performance.now(), isIdle: false }
    if (current) pending = { ...flap, start: flap.start + HANDOVER_MS }
    else current = flap
    wake()
  }

  function finish() {
    if (!isLanded || isDisposed || launch) return
    launch = { start: performance.now(), carry: lastPose, isStill: reducedMotion.matches }
    stop()
    resize()
  }

  function reset() {
    if (!isLanded || isDisposed) return
    stop()
    launch = null
    deck = []
    lastIdle = lastAnswer = -1
    resize()
  }

  function prepare() {
    const [newWidth, newHeight] = [max(1, view.clientWidth), max(1, view.clientHeight)]
    if (isDisposed || (width === newWidth && height === newHeight)) return
    width = newWidth
    height = newHeight
    figures = projectFigures(width, height)
    film.resize(width, height, 1)
    layer.resize(width, height, figures)
    deck = []
  }

  // Видеокарта собирает шейдер и принимает спрайты при первом рисовании: пусть это случится под обложкой
  function warmUp() {
    layer.draw(ALL_FIGURES, figures.map((figure) => ({ ...rest(figure), color: 1 })))
  }

  function land() {
    if (isLanded || isDisposed) return
    isLanded = true
    film.land()
    resize()
  }

  function resize() {
    if (!isLanded || isDisposed || document.hidden) return
    prepare()
    if (draw(performance.now())) wake()
    else scheduleIdle()
  }

  function settle() {
    if (!isLanded) return
    if (launch && reducedMotion.matches) launch.isStill = true
    stop()
    resize()
  }

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    stop()
    reducedMotion.removeEventListener('change', settle)
    document.removeEventListener('visibilitychange', settle)
    layer.dispose()
  }

  prepare()
  warmUp()
  reducedMotion.addEventListener('change', settle)
  document.addEventListener('visibilitychange', settle)
  return { prepare, land, answer, finish, reset, resize, dispose }
}
