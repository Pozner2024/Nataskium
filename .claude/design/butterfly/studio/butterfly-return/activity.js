// Lightweight answer and finish effects, independent of the intro's 3D renderer.
function createButterflyEdges(canvas, image, card) {
  const ctx=canvas.getContext('2d')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const tile=224, count=12
  const cropRects=[[49,78,351,236],[425,91,299,208],[39,335,355,231],[403,340,335,224],[43,588,350,252],[405,605,332,222],[812,80,303,207],[1194,80,307,211],[808,340,319,204],[1194,340,306,206],[812,607,310,222]]
  let lastMask=-1
  const order=[0,3,5,2,4,1,7,10,8,11,9,6]
  let w=1,h=1,positions=[],flaps=new Map(),launch=null,frameId=0,turn=0,disposed=false,drawnFrames=0
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
  function layout(){
    const rect=canvas.getBoundingClientRect(),box=card.getBoundingClientRect()
    w=Math.max(1,rect.width);h=Math.max(1,rect.height)
    const density=Math.min(devicePixelRatio||1,2,Math.sqrt(1280*720/(w*h)))
    canvas.width=Math.max(1,Math.round(w*density));canvas.height=Math.max(1,Math.round(h*density))
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    // Project the exact printed specimen positions from the final WebGL camera.
    // No layout or relocation is applied to the book or the butterflies.
    const pose=motion.pose(motion.sourceTime(motion.duration),w,h,motion.duration)
    const dot=(a,b)=>a.reduce((v,n,i)=>v+n*b[i],0)
    const project=p=>{const v=p.map((n,j)=>n-pose.eye[j]),z=dot(v,pose.forward);return [(1+dot(v,pose.right)*pose.lens*h/w/z)*w*.5,(1-dot(v,pose.up)*pose.lens/z)*h*.5]}
    const point=(x,y)=>{const u=(x/768)-1,dist=Math.abs(u),pageY=motion.spread.top-.0155*Math.exp(-dist*36)+.0045*Math.exp(-dist*12);return [motion.spread.x+motion.spread.leaf*u,pageY+.0003,motion.spread.z+motion.spread.depth*(.5-y/896)]}
    positions=cropRects.map(([x,y,cw,ch],i)=>{
      const center=point(x+cw/2,y+ch/2),p=project(center),left=project(point(x,y+ch/2)),right=project(point(x+cw,y+ch/2))
      const size=Math.hypot(right[0]-left[0],right[1]-left[1])*Math.max(cw,ch)/cw*224/212
      return {x:p[0],y:p[1],size,side:i<6?0:1,angle:Math.atan2(right[1]-left[1],right[0]-left[0])}
    })
    const bug=pose.bug,p=project(bug),l=project([bug[0]-.045,bug[1],bug[2]]),r=project([bug[0]+.045,bug[1],bug[2]])
    positions.push({x:p[0],y:p[1],size:Math.hypot(r[0]-l[0],r[1]-l[1])*224/212,side:1,angle:0})
    lastMask=-1
    draw(performance.now())
  }
  function sprite(i,x,y,size,angle,fold,lift,opacity,shadow=true){
    const sx=(i%4)*tile,sy=Math.floor(i/4)*tile
    const half=size/2, mid=tile/2, body=7, bodyWidth=body*size/tile
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=opacity
    // A soft contact shadow only appears while the illustration lifts off the paper.
    if(shadow&&lift>0){
      ctx.save();ctx.globalAlpha=opacity*Math.min(.16,lift*.014);ctx.fillStyle='#59452e'
      ctx.beginPath();ctx.ellipse(0,lift+5,half*.64*(.6+.4*fold),size*.09,0,0,Math.PI*2);ctx.fill();ctx.restore()
    }
    const halfPx=(mid-body)*size/tile
    const spread=Math.max(.16,fold)
    // The wings pivot independently against the unmoving central body.
    ctx.save();ctx.translate(-bodyWidth,0);ctx.transform(spread,.075*(1-spread),0,1,0,0)
    ctx.drawImage(image,sx,sy,mid-body,tile,-halfPx,-half,halfPx,size);ctx.restore()
    ctx.save();ctx.translate(bodyWidth,0);ctx.transform(spread,-.075*(1-spread),0,1,0,0)
    ctx.drawImage(image,sx+mid+body,sy,mid-body,tile,0,-half,halfPx,size);ctx.restore()
    ctx.drawImage(image,sx+mid-body,sy,body*2,tile,-bodyWidth,-half,bodyWidth*2,size)
    ctx.restore()
  }
  function draw(now){
    if(disposed||!positions.length)return
    drawnFrames++
    ctx.clearRect(0,0,w,h)
    let active=false,mask=0
    for(let i=0;i<count;i++){
      const p=positions[i];let x=p.x,y=p.y,angle=p.angle,fold=1,lift=0,scale=1,alpha=.94
      if(launch!==null){
        const delay=680*(p.y/h)+62*(i%3),elapsed=(now-launch-delay)/1000
        if(reduced.matches){mask|=1<<i;continue}
        if(elapsed>=0){
          mask|=1<<i
          const duration=1.40+1.35*(p.y/h)+(i%3)*.06, u=clamp(elapsed/duration)
          if(u>=1)continue
          active=true
          const takeoff=smooth(elapsed/.24), vertical=smooth(u)
          const swing=Math.sin(u*Math.PI*2+i*.63)*Math.sin(Math.PI*u)
          const away=(p.side===0?-1:1)
          const room=Math.max(0,Math.min(p.x-p.size*.53,w-p.x-p.size*.53))
          x+=Math.min(room*.7,p.size*.30)*(away*.64*Math.sin(Math.PI*u)+swing*.36)
          y-=vertical*(p.y+p.size*1.35)
          lift=takeoff*13;angle+=away*.20*Math.sin(Math.PI*u)+swing*.19
          scale=1+.22*Math.sin(Math.PI*u);alpha=1-smooth((u-.72)/.28)
          const phase=elapsed*(3.25+(i%4)*.21)*Math.PI*2+i*.16
          fold=1-takeoff*(.80*(.5+.5*Math.sin(phase)))
        }else {active=true;continue}
      }else if(flaps.has(i)){
        const d=(now-flaps.get(i))/1000
        if(d<0){active=true;continue}
        else if(d<.92){
          active=true;mask|=1<<i
          const u=d/.92,env=Math.sin(Math.PI*u)**.82
          const phase=d*(3.3+(i%3)*.24)*Math.PI*2
          fold=1-.79*env*(.5+.5*Math.cos(phase));lift=9*env
          y-=lift;x+=Math.sin(phase*.5)*2.6*env;angle+=.06*Math.sin(phase)*env;scale=1+.055*env;alpha=1
        }else {flaps.delete(i);continue}
      }else continue
      sprite(i,x,y,p.size*scale,angle,fold,lift,alpha)
    }
    if(mask!==lastMask){
      lastMask=mask;renderFlight(motion.sourceTime(motion.duration),w,h,null,382,motion.duration,mask)
    }
    return active
  }
  function animate(now){
    frameId=0
    if(draw(now))frameId=requestAnimationFrame(animate)
  }
  function wake(){
    if(!frameId&&!disposed)frameId=requestAnimationFrame(animate)
  }
  function answer(){
    if(disposed||launch!==null||reduced.matches)return
    const now=performance.now()
    const bounds=card.getBoundingClientRect()
    const visible=order.filter(i=>{const p=positions[i];return p.x>-p.size*.1&&p.x<w+p.size*.1&&p.y>0&&p.y<h})
    const clear=visible.filter(i=>{const p=positions[i];return p.x<bounds.left||p.x>bounds.right||p.y<bounds.top||p.y>bounds.bottom})
    const pool=clear.length>=2?clear:visible
    if(!pool.length)return
    const a=pool[turn++%pool.length],other=pool.filter(i=>i!==a&&positions[i].side!==positions[a].side)
    const b=other.length?other[turn%other.length]:pool.find(i=>i!==a)
    flaps.set(a,now);if(b!==undefined)flaps.set(b,now+105);wake()
  }
  function finish(){
    if(disposed||launch!==null)return
    flaps.clear();launch=performance.now()
    if(reduced.matches)draw(launch);else wake()
  }
  function reset(){
    if(frameId)cancelAnimationFrame(frameId);frameId=0;launch=null;turn=0;flaps.clear();layout()
  }
  const observer=new ResizeObserver(layout);observer.observe(canvas);observer.observe(card)
  reduced.addEventListener('change',reset)
  layout()
  return {answer,finish,reset,resize:layout,
    state:()=>({running:!!frameId,flapping:flaps.size,finished:launch!==null,drawnFrames}),
    destroy(){disposed=true;observer.disconnect();reduced.removeEventListener('change',reset);if(frameId)cancelAnimationFrame(frameId)}
  }
}

// Prototype/demo only. The real assignment UI will use the shared Nataskium card
// and call the effect API for answer and finished events; this does not change it.
async function openButterflyActivity(){
  if(document.getElementById('butterfly-activity'))return
  const sprites=artwork('butterfly-sprites.webp')
  await sprites.decode()
  if(document.getElementById('butterfly-activity'))return
  const root=document.createElement('section');root.id='butterfly-activity'
  root.setAttribute('aria-label','Интерактивное превью темы с бабочками')
  root.innerHTML=`
    <style>
    #butterfly-activity{position:fixed;inset:0;width:100vw;height:100dvh;z-index:10000;overflow:hidden;display:grid;place-items:center;box-sizing:border-box;background:transparent;isolation:isolate;color:#242b27;font-family:Onest,system-ui,-apple-system,sans-serif;animation:butterfly-reveal .4s ease both}
    #butterfly-activity canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
    #butterfly-activity .activity-card{position:relative;z-index:2;box-sizing:border-box;width:min(760px,calc(100vw - 300px));max-height:calc(100dvh - 48px);overflow:auto;border:1px solid rgba(81,105,78,.4);border-radius:22px;background:rgba(255,251,242,.83);padding:30px 34px 26px;box-shadow:0 12px 45px rgba(67,51,32,.12);text-align:left;animation:butterfly-card-in .55s cubic-bezier(.16,1,.3,1) both}
    #butterfly-activity .activity-top{display:flex;align-items:center;justify-content:space-between;gap:12px;color:#516b51;font-size:13px;font-weight:650;margin-bottom:16px}
    #butterfly-activity .activity-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase}
    #butterfly-activity h2{color:#243e30;font-size:clamp(23px,3vw,34px);line-height:1.2;margin:0 0 24px;font-weight:750}
    #butterfly-activity .activity-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    #butterfly-activity button{font:inherit;position:relative;inset:auto;cursor:pointer;color:#273d32;border:1.5px solid #c0c6b8;border-radius:12px;background:rgba(255,253,246,.72);padding:14px 15px;min-height:54px;font-weight:630;text-align:left;transition:background .16s,border-color .16s,opacity .16s;box-sizing:border-box;box-shadow:none}
    #butterfly-activity button:hover{border-color:#6e8d70;background:#f2f6ec}
    #butterfly-activity button:focus-visible{outline:2px solid #457d4b;outline-offset:3px}
    #butterfly-activity button[data-selected]{background:#e8f0df;border-color:#78906c}
    #butterfly-activity button:disabled{cursor:default}
    #butterfly-activity .activity-bottom{display:flex;gap:14px;align-items:center;justify-content:space-between;margin-top:22px}
    #butterfly-activity .activity-note{font-size:12px;color:#78806e}
    #butterfly-activity .activity-finish{background:transparent;color:#4f6c50;border:0;text-decoration:underline;padding:4px;min-height:40px;font-size:13px;white-space:nowrap}
    #butterfly-activity .activity-result{text-align:center}
    #butterfly-activity .activity-score{font-size:50px;color:#4f7950;margin:6px auto 18px;font-weight:750}
    #butterfly-activity .activity-repeat{background:#e98d34;color:#243021;border:0;display:block;margin:20px auto 0;text-align:center;padding:11px 26px}
    @keyframes butterfly-reveal{from{opacity:0}to{opacity:1}}
    @keyframes butterfly-card-in{from{transform:translateY(45vh) scale(.96);opacity:0}to{transform:none;opacity:1}}
    @media(max-width:759px){#butterfly-activity .activity-card{width:calc(100vw - 24px);max-width:560px;max-height:calc(100dvh - 36px);padding:19px 16px 15px;border-radius:18px}#butterfly-activity .activity-top{margin-bottom:13px}#butterfly-activity h2{font-size:23px;margin-bottom:15px}#butterfly-activity .activity-options{grid-template-columns:1fr;gap:8px}#butterfly-activity button{min-height:44px;padding:10px 12px;font-size:14px}#butterfly-activity .activity-bottom{margin-top:11px}#butterfly-activity .activity-note{font-size:11px}#butterfly-activity .activity-score{font-size:43px}#butterfly-activity .activity-finish{font-size:12px;padding:4px}}
    @media(max-height:600px) and (max-width:759px){#butterfly-activity .activity-card{max-height:calc(100dvh - 24px)}#butterfly-activity .activity-options{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(prefers-reduced-motion:reduce){#butterfly-activity{animation:none}#butterfly-activity button{transition:none}#butterfly-activity .activity-card{animation:none}}
    </style>
    <canvas aria-hidden="true"></canvas>
    <div class="activity-card" role="region" aria-live="polite"></div>`
  document.body.appendChild(root)
  for(const p of [document.querySelector('button'),document.getElementById('sound-preview-toggle')])if(p)p.hidden=true
  const card=root.querySelector('.activity-card'),decoration=root.querySelector('canvas')
  const edges=createButterflyEdges(decoration,sprites,card)
  // Stop the render loop of the intro before using the single lightweight canvas.
  const quiz=[
    {q:'К какому отряду относятся бабочки?',options:['Жесткокрылые','Чешуекрылые','Перепончатокрылые','Двукрылые'],correct:1},
    {q:'Что помогает бабочке чувствовать запахи?',options:['Усики','Крылья','Ножки','Глаза'],correct:0},
    {q:'Как называется стадия перед взрослой бабочкой?',options:['Икринка','Птенец','Куколка','Личинка жука'],correct:2}
  ]
  let current=0,score=0,answered=0,busy=false,done=false,nextTimer=0
  function finish(){
    if(done)return;done=true;busy=true;clearTimeout(nextTimer)
    decoration.style.zIndex='3'
    // Keep the result immediately usable even during the visual celebration.
    card.innerHTML='<div class="activity-result"><div class="activity-kicker">Завершено</div><h2>Задание выполнено!</h2><div class="activity-score">'+score+'/'+quiz.length+'</div><p>Бабочки отправляются в полёт.</p><button class="activity-repeat">Пройти ещё раз</button></div>'
    card.querySelector('.activity-repeat').onclick=()=>{clearTimeout(nextTimer);current=score=answered=0;busy=done=false;decoration.style.zIndex='1';render();edges.reset()}
    edges.finish()
  }
  function render(){
    const q=quiz[current];busy=false
    card.innerHTML='<div class="activity-top"><span class="activity-kicker">Викторина · превью</span><span>'+(current+1)+' / '+quiz.length+'</span></div><h2>'+q.q+'</h2><div class="activity-options">'+q.options.map((o,i)=>'<button data-answer="'+i+'">'+o+'</button>').join('')+'</div><div class="activity-bottom"><span class="activity-note">Выбери вариант ответа</span><button class="activity-finish">Завершить задание</button></div>'
    card.querySelectorAll('[data-answer]').forEach(button=>button.onclick=()=>{
      if(busy||done)return;busy=true;answered++;if(Number(button.dataset.answer)===q.correct)score++
      button.dataset.selected='';card.querySelectorAll('[data-answer]').forEach(b=>b.disabled=true)
      edges.answer()
      nextTimer=setTimeout(()=>{if(++current>=quiz.length)finish();else render()},750)
    })
    card.querySelector('.activity-finish').onclick=finish
    requestAnimationFrame(()=>edges.resize())
  }
  render()
  window.__butterflyActivity={edges,get current(){return current},get done(){return done}}
  window.addEventListener('pagehide',()=>{clearTimeout(nextTimer);edges.destroy()},{once:true})
}
