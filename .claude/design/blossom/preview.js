const composition = document.querySelector('main')
const canvas = document.querySelector('#desk')
const steam = document.querySelector('#steam')
const overlay = document.querySelector('#question')
const control = document.querySelector('#control')
const diagnostic = document.querySelector('#diagnostic')
const query = new URLSearchParams(location.search)
const standalone = location.protocol === 'file:' || query.has('watch')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const resetQuestion = createDeskQuestion(overlay)
const { duration, ease } = Blossom
const clock = { t: 0 }
let renderer
let startedAt = 0
const canopy = new Image()
const sea = new Image()
const dusk = new Image()
const petals = new Image()
const timeline = gsap.timeline({ paused: true }).to(clock, {
  t: duration,
  duration,
  ease: 'none',
  onUpdate: () =>
    frame(clock.t)
})
if (!standalone) window.__timelines = { 'blossom': timeline }

function steamAt(s) {
  const ctx = steam.getContext('2d')
  const { width: w, height: h } = steam
  ctx.clearRect(0, 0, w, h)
  const opacity = ease(s.t, 6.28, 6.72) * (1 - ease(s.t, 9.69, 10.39))
  if (!opacity) return
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const [x, y, z] = s.items.mug
  const { PI, sin, cos } = Math
  for (let i = 0; i < 51; i++) {
    const angle = i * 2.4
    const age = ((s.t - 6.15) * .51 + i * .171) % 1
    const height = age * 15
    const spread = 1.35 + .53 * age
    const dx = spread * cos(angle) + sin(age * 6 + s.t * 2) + age * sin(age * 12 + s.t)
    const dz = spread * sin(angle) + .48 * cos(age * 6 + s.t)
    const point = [x + dx - s.eye[0], y + 8.25 + height - s.eye[1], z + dz - s.eye[2]]
    const scale = h / (2 * s.lens * dot(point, s.forward))
    if (scale <= 0) continue
    const px = w * .5 + scale * dot(point, s.right),
      py = h * .5 - scale * dot(point, s.up)
    const r = scale * (.76 + 2.19 * age)
    const grad = ctx.createRadialGradient(px, py, 0, px, py, r)
    grad.addColorStop(0, '#fffdf4')
    grad.addColorStop(1, '#fffdf400')
    ctx.globalAlpha = opacity * .096 * sin(PI * age)
    ctx.fillStyle = grad
    ctx.fillRect(px - r, py - r, 2 * r, 2 * r)
  }
}

function frame(t) {
  if (!renderer) return
  clock.t = t
  const state = Blossom.frame(t, canvas.width / canvas.height)
  renderer.render(state)
  steamAt(state)
  showQuestion(state.question)
}

function showQuestion(progress) {
  overlay.style.opacity = progress
  overlay.style.transform = 'translateY(' + ((1 - progress) * 5) + '%)'
  overlay.inert = progress < 1
  const label = progress === 1 ? 'Повторить' : 'Пропустить'
  if (control.textContent !== label) control.textContent = label
}

function release() {
  gsap.ticker.remove(tick)
  renderer?.dispose()
  renderer = null
}

function fallback(error) {
  release()
  canvas.hidden = control.hidden = true
  // Use the display's final crop even on a device with no WebGL context.
  const background = dusk
  const ctx = steam.getContext('2d')
  const aspect = steam.width / steam.height
  const height = 2 * Blossom.finalDistance * Blossom.frame(duration, aspect).lens
  const sw = background.width * aspect * height / Blossom.display[0]
  const sh = background.height * height / Blossom.display[1]
  ctx.globalAlpha = 1
  const [u, v] = [.5, .5]
  if (background.naturalWidth) ctx.drawImage(background, u * background.width - sw / 2, v * background.height - sh / 2, sw, sh, 0, 0, steam.width,
    steam.height)
  showQuestion(1)
  if (error && query.has('debug')) {
    diagnostic.hidden = false
    diagnostic.textContent = String(error)
  }
}

function finish() {
  frame(duration)
  release()
  overlay.querySelector('h1').focus({ preventScroll: true })
}

// The studio owns its GSAP playhead. A direct preview advances independently of its injected pause.
function play() {
  gsap.ticker.remove(tick)
  resetQuestion()
  renderer ??= createBlossomRenderer(canvas, sea, dusk, petals, canopy)
  if (!renderer || reduced.matches) return fallback()
  frame(0)
  startedAt = gsap.ticker.time
  gsap.ticker.add(tick)
}

function tick(now) {
  const t = Math.max(0, now - startedAt)
  if (t >= duration) return finish()
  frame(t)
}

async function init() {
  if (standalone) document.documentElement.dataset.watch = ''
  if (standalone && query.get('width') > 0) composition.style.setProperty('--preview', Number(query.get('width')) +
    'px')
  dusk.src = 'dusk.webp'
  if (standalone && reduced.matches && !query.has('at')) {
    await dusk.decode()
    return fallback()
  }
  canopy.src = 'canopy.webp'
  sea.src = 'coast.webp'
  petals.src = 'blossom.webp'
  await Promise.all([sea.decode(), dusk.decode(), petals.decode(), canopy.decode()])
  renderer = createBlossomRenderer(canvas, sea, dusk, petals, canopy)
  if (!renderer) return fallback('WebGL2 недоступен')
  canvas.addEventListener('webglcontextlost', () => fallback('Контекст WebGL потерян'))
  if (!standalone) return frame(clock.t)
  control.hidden = false
  control.onclick = () => overlay.inert ? finish() : play()
  reduced.addEventListener('change', () => { if (reduced.matches) fallback() })
  if (query.has('at')) return frame(Math.min(duration, Math.max(0, Number(query.get('at')) || 0)))
  play()
}
const ready = init().catch(fallback)
window.__hf = window.__hf || {}
window.__hf.buildReady = window.__hf.buildReady || {}
window.__hf.buildReady['blossom'] = ready
if (!standalone) window.addEventListener('hf-seek', e => {
  clock.t = e.detail.time
  if (renderer) frame(clock.t)
  else e.detail.waitUntil?.(ready)
})
