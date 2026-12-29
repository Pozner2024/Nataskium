// The rectangles follow the figures in textbook.png, in atlas order.
// The last three values locate the body axis, half-width and head inside the tile.
const butterflyFigures = [
  [49, 78, 351, 236, .494, .028, .374], [425, 91, 299, 208, .499, .015, .442],
  [39, 335, 355, 231, .506, .026, .42], [403, 340, 335, 224, .509, .029, .4],
  [43, 588, 350, 252, .496, .029, .39], [405, 605, 332, 222, .503, .024, .405],
  [812, 80, 303, 207, .497, .023, .42], [1194, 80, 307, 211, .499, .027, .409],
  [808, 340, 319, 204, .51, .025, .409], [1194, 340, 306, 206, .508, .028, .404],
  [812, 607, 310, 222, .503, .024, .367]
]

function projectButterflies(width, height) {
  const end = motion.duration
  const pose = activityCamera(motion.sourceTime(end), width, height, end)
  const { top, x, z, leaf, depth } = motion.spread
  const dot = (a, b) => a.reduce((sum, n, j) => sum + n * b[j], 0)
  const tileMargin = 224 / 212
  function project(point) {
    const d = point.map((n, j) => n - pose.eye[j])
    const f = height * pose.lens * .5 / dot(d, pose.forward)
    return [width * .5 + dot(d, pose.right) * f, height * .5 - dot(d, pose.up) * f]
  }
  function page(u, v) {
    const t = u / 768 - 1
    const y = top - .0155 * Math.exp(-Math.abs(t) * 36) + .0045 * Math.exp(-Math.abs(t) * 12)
    return project([x + leaf * t, y + .0003, z + depth * (.5 - v / 896)])
  }
  const positions = butterflyFigures.map(([u, v, w, h, axis, hinge, head], index) => {
    const [cx, cy] = page(u + w / 2, v + h / 2)
    const span = (page(u + w, v + h / 2)[0] - page(u, v + h / 2)[0]) * tileMargin
    const tall = (page(u + w / 2, v + h)[1] - page(u + w / 2, v)[1]) * tileMargin * w / h
    return { index, x: cx, y: cy, width: span, height: tall, axis, hinge, head, inkHeight: tall * h / w }
  })
  const [bx, by] = project(pose.bug)
  const tip = project([pose.bug[0] + motion.halfSpan, pose.bug[1], pose.bug[2]])
  const size = (tip[0] - bx) * 2 * tileMargin
  positions.push({ index: 11, x: bx, y: by, width: size, height: size, axis: .5, hinge: .025, head: .39, inkHeight: size * .61 })
  return positions
}

function createButterflyEdges(view, image, card) {
  const all = (1 << (butterflyFigures.length + 1)) - 1
  const layer = createWingLayer(view, image, all)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const answerMs = 635, idleMs = 1130, handoverMs = 72
  let width = 0, height = 0, positions = []
  let current = null, pending = null, launch = null, lastPose = null
  let idleTimer = 0, frameId = 0, disposed = false, drawnFrames = 0
  let deck = [], lastAnswer = -1, lastIdle = -1
  const ramp = (t, a, b) => motion.ramp(t, a, b)
  const pulse = (t, a, b) => t > a && t < b ? Math.sin(Math.PI * (t - a) / (b - a)) ** 2 : 0
  // One seeded sequence per activity: shuffled selections without repeat, reproducible in preview.
  let randomSeed = 0x9e3779b9
  const randomUnit = () => {
    randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0
    return randomSeed / 4294967296
  }
  const choose = list => list.length ? list[Math.floor(randomUnit() * list.length)] : undefined
  const clockMs = () => gsap.ticker.time * 1000

  function edgeFigures() {
    const box = card.getBoundingClientRect()
    const visible = positions.filter(p => {
      const dx = p.width * .20, dy = p.height * .16
      if (p.x < dx || p.x > width - dx || p.y < dy || p.y > height - dy) return false
      return p.x + dx < box.left || p.x - dx > box.right || p.y + dy < box.top || p.y - dy > box.bottom
    })
    const outside = visible.filter(p => p.index < 6 ? p.index % 2 === 0 : p.index % 2 === 1)
    return (outside.length >= 2 ? outside : visible).map(p => p.index)
  }

  function nextAnswer(ids) {
    deck = deck.filter(i => ids.includes(i))
    if (!deck.length) deck = [...ids]
    const other = deck.filter(i => i !== lastAnswer && i !== current?.index)
    const index = choose(other) ?? choose(deck.filter(i => i !== lastAnswer)) ?? choose(deck)
    deck.splice(deck.indexOf(index), 1)
    lastAnswer = index
    return index
  }

  function rest(p) {
    return { p, x: p.x, y: p.y, angle: 0, scale: 1, fold: 0, flex: 0, roll: 0, pitch: 0, lift: 0, color: 0 }
  }

  function flutter(p, time, idle) {
    const pose = rest(p)
    if (idle) {
      const open = pulse(time, 0, 1)
      pose.fold = open * (.51 + .12 * Math.sin(p.index))
      pose.flex = .08 * Math.sin(time * Math.PI * 2)
      pose.roll = .035 * open
      pose.pitch = -.08 * open
      pose.color = .37 * open
      return pose
    }
    const burst = pulse(time, 0, .45) + .84 * pulse(time, .38, .94)
    const air = pulse(time, 0, 1)
    pose.y -= air * Math.min(19, p.width * .072)
    pose.x += .011 * p.width * Math.sin(time * Math.PI * 2) * air
    pose.angle = .055 * air * Math.sin(time * Math.PI * 2)
    pose.scale += .037 * air
    pose.fold = 1.24 * burst
    pose.flex = .24 * Math.sin(time * Math.PI * 4) * Math.sin(time * Math.PI)
    pose.roll = .08 * Math.sin(time * Math.PI * 2)
    pose.pitch = -.16 * air
    pose.lift = .43 * air
    pose.color = Math.min(1, .77 * air + .57 * burst)
    return pose
  }
  function ascent(p, elapsed) {
    const i = p.index
    const duration = 1.15 + 1.04 * p.y / height + .075 * (i % 3)
    const t = elapsed / duration
    if (t >= 1) return null
    const pose = rest(p)
    const side = p.x < width / 2 ? -1 : 1
    const airborne = ramp(elapsed, 0, .32)
    const beat = elapsed * (19.8 + (i % 5) * 1.14) + .51 * (Math.sin(elapsed * 6.7 + i) - Math.sin(i))
    const stroke = .5 - .5 * Math.cos(beat)
    const glide = 1 - .41 * pulse(t, .37, .64)
    const drift = Math.sin(t * Math.PI * 2.3 + i * 2.43)
    const rise = t * t * (2.12 - 1.12 * t)
    const up = Math.sin(Math.PI * t)
    const distance = p.y + p.height * .68
    const clearance = Math.max(0, Math.min(p.x, width - p.x) / p.width - .41)
    const arc = Math.min(clearance, .1) * side
    pose.x += p.width * up * (arc + .095 * drift)
    pose.y -= distance * rise + p.height * airborne * (.057 + .013 * Math.sin(beat - .75))
    pose.angle = up * (.22 * drift + .11 * side)
    pose.scale = 1 + .044 * pulse(t, 0, .29) - .29 * ramp(t, .09, .89)
    pose.fold = ramp(elapsed, 0, .105) * (.04 + 1.18 * stroke * glide)
    pose.flex = airborne * .24 * Math.sin(beat) * glide
    pose.roll = airborne * (.15 * drift + .08 * side)
    pose.pitch = -.23 * airborne
    pose.lift = ramp(elapsed, 0, .53)
    pose.color = ramp(elapsed, 0, .24)
    return pose
  }

  function drawFlight(now) {
    if (launch.still) {
      layer.draw(width, height, all, [])
      return false
    }
    const age = Math.max(0, now - launch.start)
    let mask = 0
    const poses = []
    for (const p of positions) {
      const row = Math.floor(p.index % 6 / 2)
      const delay = row * 340 + (p.index * 71 % 213) + (p.index >= 6 ? 74 : 0)
      const elapsed = age - delay
      if (elapsed < 0 && p.index !== launch.carry?.p.index) continue
      mask |= 1 << p.index
      const pose = ascent(p, Math.max(0, elapsed) / 1000)
      if (!pose) continue
      // An early finish can interrupt a wingbeat before it has settled.
      if (launch.carry?.p === p && age < 140) {
        const ease = ramp(age, 0, 140)
        for (const key of Object.keys(pose)) {
          if (key !== 'p') pose[key] = mix(launch.carry[key], pose[key], ease)
        }
      }
      poses.push(pose)
    }
    layer.draw(width, height, mask, poses)
    return poses.length > 0 || mask !== all
  }

  function cancelIdle() {
    clearTimeout(idleTimer)
    idleTimer = 0
  }
  function scheduleIdle() {
    if (disposed || idleTimer || launch !== null || document.hidden || reduced.matches) return
    idleTimer = setTimeout(() => {
      idleTimer = 0
      const ids = edgeFigures()
      const index = choose(ids.filter(i => i !== lastIdle && i !== lastAnswer))
        ?? choose(ids.filter(i => i !== lastIdle)) ?? choose(ids)
      if (index === undefined) return scheduleIdle()
      lastIdle = index
      current = { index, start: clockMs(), idle: true }
      wake()
    }, 2150 + randomUnit() * 3150)
  }

  function draw(now) {
    drawnFrames++
    if (launch) return drawFlight(now)
    if (pending && now >= pending.start) {
      current = pending
      pending = null
    }
    if (current) {
      const { index, start, idle } = current
      const progress = Math.max(0, now - start) / (idle ? idleMs : answerMs)
      if (progress < 1) {
        const pose = flutter(positions[index], progress, idle)
        if (pending) {
          const close = ramp(now, pending.start - handoverMs, pending.start)
          for (const key of ['fold', 'flex', 'roll', 'pitch', 'color']) pose[key] *= 1 - close
        }
        lastPose = pose
        layer.draw(width, height, 1 << index, [pose])
        return true
      }
      current = lastPose = null
    }
    layer.draw(width, height, 0, [])
    return !!pending
  }

  function sleep() {
    if (frameId) gsap.ticker.remove(animate)
    frameId = 0
  }
  function animate(time) {
    if (disposed || document.hidden) { sleep(); return }
    if (!draw(time * 1000)) { sleep(); scheduleIdle() }
  }
  function wake() {
    if (!frameId && !disposed && !document.hidden) { frameId = 1; gsap.ticker.add(animate) }
  }
  function stop() {
    cancelIdle()
    sleep()
    current = pending = lastPose = null
  }

  function answer() {
    if (disposed || launch !== null || reduced.matches) return
    const pool = edgeFigures()
    if (!pool.length) return
    cancelIdle()
    const index = nextAnswer(pool)
    const start = clockMs() + (current ? handoverMs : 0)
    if (current) pending = { index, start, idle: false }
    else current = { index, start, idle: false }
    wake()
  }
  function finish() {
    if (disposed || launch !== null) return
    card.classList.toggle('is-still', reduced.matches)
    launch = { start: clockMs(), carry: lastPose, still: reduced.matches }
    stop()
    layout()
  }
  function reset() {
    if (disposed) return
    stop()
    launch = null
    card.classList.toggle('is-still', reduced.matches)
    deck = []
    lastIdle = lastAnswer = -1
    layout()
  }

  function layout() {
    if (disposed || document.hidden) return
    const rect = view.getBoundingClientRect()
    if (width !== rect.width || height !== rect.height) {
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      positions = projectButterflies(width, height)
      layer.resize(width, height, positions)
      deck = []
    }
    if (reduced.matches) card.classList.add('is-still')
    // A centred question would cover the entire page on a phone.
    const bottom = !launch && height >= width
    card.style.top = bottom ? Math.max(0, (height - card.offsetHeight) / 2 - 22) + 'px' : '0'
    if (draw(clockMs())) wake()
    else scheduleIdle()
  }

  function visibility() {
    if (launch && reduced.matches) launch.still = true
    stop()
    if (!document.hidden) layout()
  }
  const observer = new ResizeObserver(layout)
  observer.observe(view)
  observer.observe(card)
  reduced.addEventListener('change', visibility)
  document.addEventListener('visibilitychange', visibility)
  layout()
  return {
    answer, finish, reset, resize: layout,
    state: () => ({ running: !!frameId, flapping: current ? 1 : 0, finished: launch !== null, drawnFrames,
      figure: current?.index ?? null, idle: !!current?.idle }),
    destroy() {
      disposed = true
      stop()
      observer.disconnect()
      reduced.removeEventListener('change', visibility)
      document.removeEventListener('visibilitychange', visibility)
      layer.destroy()
    }
  }
}


// Prototype/demo only. The real assignment UI will use the shared Nataskium card
// and call the effect API for answer and finished events; this does not change it.
function openButterflyActivity(sprites){
  if(document.getElementById('butterfly-activity'))return
  const root=document.createElement('section');root.id='butterfly-activity'
  root.setAttribute('aria-label','Интерактивное превью темы с бабочками')
  root.innerHTML=`
    <style>
    #butterfly-activity{position:fixed;inset:0;width:100vw;height:100dvh;z-index:10000;overflow:hidden;display:grid;place-items:center;box-sizing:border-box;background:transparent;isolation:isolate;color:#242b27;font-family:Onest,system-ui,-apple-system,sans-serif}
    #butterfly-activity .activity-card{position:relative;z-index:2;box-sizing:border-box;width:min(760px,max(315px,min(51vw,89dvh)));max-height:calc(100dvh - 48px);overflow:auto;border:1px solid rgb(81 105 78 / .4);border-radius:22px;background:rgb(255 251 242 / .95);padding:30px 34px 26px;box-shadow:0 12px 45px rgb(67 51 32 / .12);text-align:left}
    #butterfly-activity .activity-top{display:flex;align-items:center;justify-content:space-between;gap:12px;color:#516b51;font-size:13px;font-weight:650;margin-bottom:16px}
    #butterfly-activity .activity-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase}
    #butterfly-activity h2{color:#243e30;font-size:clamp(23px,3vw,34px);line-height:1.2;margin:0 0 24px;font-weight:750}
    #butterfly-activity .activity-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    #butterfly-activity button{font:inherit;position:relative;inset:auto;cursor:pointer;color:#273d32;border:1.5px solid #c0c6b8;border-radius:12px;background:rgb(255 253 246 / .72);padding:14px 15px;overflow-wrap:anywhere;min-height:54px;font-weight:630;text-align:left;transition:background .16s,border-color .16s,opacity .16s;box-sizing:border-box;box-shadow:none}
    #butterfly-activity button:hover{border-color:#6e8d70;background:#f2f6ec}
    #butterfly-activity button:focus-visible{outline:2px solid #457d4b;outline-offset:3px}
    #butterfly-activity button[data-selected]{background:#e8f0df;border-color:#78906c}
    #butterfly-activity button:disabled{cursor:default}
    #butterfly-activity .activity-bottom{display:flex;gap:14px;align-items:center;justify-content:space-between;margin-top:22px}
    #butterfly-activity .activity-note{font-size:12px;color:#78806e}
    #butterfly-activity .activity-finish{background:transparent;color:#4f6c50;border:0;text-decoration:underline;padding:4px;min-height:40px;font-size:13px;white-space:nowrap}
    #butterfly-activity .activity-card.is-result{width:min(420px,calc(100vw - 32px));background:#fffaf0;padding:22px 18px}
    #butterfly-activity .activity-result{text-align:center}
    #butterfly-activity .activity-result h2{margin:5px 0;font-size:clamp(22px,3vw,30px)}
    #butterfly-activity .activity-score{font-size:50px;color:#4f7950;margin:4px auto 10px;font-weight:750}
    #butterfly-activity .activity-repeat{background:#e98d34;color:#243021;border:0;display:block;margin:10px auto 0;text-align:center;padding:11px 26px}
    @media(orientation:portrait){#butterfly-activity .activity-card{width:min(560px,calc(100vw - 24px))}}
    @media(max-width:759px),(max-height:600px){#butterfly-activity .activity-card{max-height:calc(100dvh - 36px);padding:19px 16px 15px;border-radius:18px}#butterfly-activity .activity-top{margin-bottom:13px}#butterfly-activity h2{font-size:23px;margin-bottom:15px}#butterfly-activity .activity-options{grid-template-columns:1fr;gap:8px}#butterfly-activity button{min-height:44px;padding:10px 12px;font-size:14px}#butterfly-activity .activity-bottom{margin-top:11px}#butterfly-activity .activity-note{font-size:11px}#butterfly-activity .activity-score{font-size:43px}#butterfly-activity .activity-finish{font-size:12px;padding:4px}}
    @media(orientation:portrait) and (max-height:710px) {
      #butterfly-activity .activity-card{padding:14px}
      #butterfly-activity h2{font-size:20px;margin-bottom:12px}
      #butterfly-activity .activity-top{margin-bottom:8px}
    }
    @media(max-height:635px), (orientation:landscape) and (max-width:759px){
      #butterfly-activity .activity-card{max-height:calc(100dvh - 24px);padding:14px}
      #butterfly-activity .activity-options{grid-template-columns:repeat(2,minmax(0,1fr))}
      #butterfly-activity button{padding:9px 7px}
      #butterfly-activity .activity-top{margin-bottom:8px}
      #butterfly-activity .activity-bottom{margin-top:7px;gap:8px}
      #butterfly-activity h2{font-size:20px;margin-bottom:12px}
    }
    #butterfly-activity .activity-card.is-still{animation:none}
    @media(prefers-reduced-motion:reduce){#butterfly-activity button{transition:none}}
    </style>
    <div class="activity-card" role="region" aria-live="polite"></div>`
  document.body.appendChild(root)
  for(const p of [document.querySelector('button'),document.getElementById('sound-preview-toggle')])if(p)p.hidden=true
  const card=root.querySelector('.activity-card')
  const edges=createButterflyEdges(scene,sprites,card)
  const quiz=[
    {q:'К какому отряду относятся бабочки?',options:['Жесткокрылые','Чешуекрылые','Перепончато\u00adкрылые','Двукрылые'],correct:1},
    {q:'Что помогает бабочке чувствовать запахи?',options:['Усики','Крылья','Ножки','Глаза'],correct:0},
    {q:'Как называется стадия перед взрослой бабочкой?',options:['Икринка','Птенец','Куколка','Личинка жука'],correct:2}
  ]
  let current=0,score=0,busy=false,done=false,nextTimer=0,cardMotion=null
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
  // GSAP controls the visible UI outside the seekable intro composition. The
  // studio freezes CSS keyframes at time zero; never use those for this card.
  function showCardNow(){
    cardMotion?.kill();cardMotion=null
    gsap.set(card,{clearProps:'transform,opacity,visibility,pointerEvents'})
  }
  function slideCard(result=false){
    showCardNow()
    if(reducedMotion.matches||document.hidden)return
    const distance=result ? innerHeight*.55+card.offsetHeight*.6 : innerHeight*.45
    gsap.set(card,{y:distance,scale:result?1:.96,opacity:0,pointerEvents:'none'})
    cardMotion=gsap.to(card,{y:0,scale:1,opacity:1,
      delay:result?(innerHeight<=600?1.62:1.41):0,duration:result?1.16:.55,
      ease:result?'power2.out':'power3.out',
      onComplete(){cardMotion=null;gsap.set(card,{clearProps:'transform,opacity,visibility,pointerEvents'});edges.resize()}
    })
  }
  function settleCard(){if(reducedMotion.matches||document.hidden)showCardNow()}
  reducedMotion.addEventListener('change',settleCard)
  document.addEventListener('visibilitychange',settleCard)
  function finish(){
    if(done)return;done=true;busy=true;clearTimeout(nextTimer)
    card.classList.add('is-result')
    card.innerHTML='<div class="activity-result"><div class="activity-kicker">Завершено</div><h2>Задание выполнено!</h2><div class="activity-score">'+score+'/'+quiz.length+'</div><button class="activity-repeat">Пройти ещё раз</button></div>'
    card.querySelector('.activity-repeat').onclick=()=>{clearTimeout(nextTimer);current=score=0;busy=done=false;card.classList.remove('is-result');showCardNow();render();edges.reset();slideCard()}
    edges.finish();slideCard(true)
  }
  function render(){
    const q=quiz[current];busy=false
    card.innerHTML='<div class="activity-top"><span class="activity-kicker">Викторина · превью</span><span>'+(current+1)+' / '+quiz.length+'</span></div><h2>'+q.q+'</h2><div class="activity-options">'+q.options.map((o,i)=>'<button data-answer="'+i+'">'+o+'</button>').join('')+'</div><div class="activity-bottom"><span class="activity-note">Выберите вариант ответа</span><button class="activity-finish">Завершить задание</button></div>'
    card.querySelectorAll('[data-answer]').forEach(button=>button.onclick=()=>{
      if(busy||done)return;busy=true;if(Number(button.dataset.answer)===q.correct)score++
      button.dataset.selected='';card.querySelectorAll('[data-answer]').forEach(b=>b.disabled=true)
      edges.answer()
      nextTimer=setTimeout(()=>{if(++current>=quiz.length)finish();else render()},750)
    })
    card.querySelector('.activity-finish').onclick=finish
    edges.resize()
  }
  render();slideCard()
  window.__butterflyActivity={edges,get current(){return current},get done(){return done}}
  window.addEventListener('pagehide',event=>{
    if(event.persisted)return
    clearTimeout(nextTimer)
    showCardNow()
    reducedMotion.removeEventListener('change',settleCard)
    document.removeEventListener('visibilitychange',settleCard)
    edges.destroy()
  })
}
