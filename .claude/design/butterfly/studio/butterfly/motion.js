// The same clock drives Studio seeks and normal playback, including reverse scrubbing.
const motion = (() => {
  const sourceDuration = 14.52
  const duration = 12.15
  const contact = .28
  const closure = 1.58
  const pencilExit = 2.26
  const unfold = 2.48
  const flight = 3.85
  const playbackFlight = 3.10
  const step = .74
  // Original illustrated red specimen, 9 cm wingspan in the classroom.
  const halfSpan = .045
  const startX = -1.05
  const pageY = .819
  const origin = [startX, pageY + .0013, 0]
  const clamp = x => Math.max(0, Math.min(1, x))
  const lerp = (a,b,t) => a+(b-a)*t
  const { cos, sin, PI } = Math

  function ramp(t, from, to) {
    const x = clamp((t-from)/(to-from))
    return x*x*x*(10+x*(6*x-15))
  }

  // Compress only the drawing and classroom journey. A Hermite span keeps
  // playback speed continuous at the departure and at the lilac.
  function sourceTime(t) {
    t = Math.max(0, Math.min(duration, t))
    if (t <= playbackFlight) return t * flight / playbackFlight
    const lilacTime = 7.25, lilacSource = 9.62
    if (t >= lilacTime) return t + lilacSource - lilacTime
    const span = lilacTime - playbackFlight
    const u = (t - playbackFlight) / span
    const u2 = u * u, u3 = u2 * u
    return (2*u3-3*u2+1)*flight + (u3-2*u2+u)*span*flight/playbackFlight
      + (-2*u3+3*u2)*lilacSource + (u3-u2)*span
  }

  // Cubic B-spline. Adjacent spans share velocity and acceleration.
  function sample(knots, k) {
    const i = Math.floor(k), t = k-i, r = 1-t
    const a = knots[Math.max(0, i-1)] ?? knots.at(-1)
    const b = knots[i] ?? knots.at(-1)
    const c = knots[i+1] ?? knots.at(-1)
    const d = knots[i+2] ?? knots.at(-1)
    return b.map((v,j) => (r*r*r*a[j] + (4-6*t*t+3*t*t*t)*v +
      (1+3*t+3*t*t-3*t*t*t)*c[j] + t*t*t*d[j])/6)
  }

  // Positions in metres. The window opens at x = -3.6, z = 5.
  const path = [
    origin, origin, [-1.025,1.10,.15], [-.78,1.44,.68],
    [-.4,1.50,1.58], [.02,1.40,3.05], [.19,1.70,5.12], [-.39,1.57,6.36],
    [-1.15,1.40,6.46], [-2.04,1.75,5.74], [-2.92,1.97,5.15],
    [-3.92,2.03,4.995], [-5.13,2.21,4.88], [-6.6,2.66,5.06],
    [-8.7,3.11,5.56], [-11.4,3.34,6.28]
  ]

  // An independent dolly and pan keep small course corrections out of the camera.
  // yaw, downward pitch, distance, sideways and vertical composition offsets.
  const camera = [
    [0,90,.63,0,0], [0,87,.65,0,0], [3,65,.72,.028,.03],
    [11,33,.81,.047,.052], [16,13,.95,.018,.062],
    [10,9,1.02,-.05,.055], [-8,10,1.05,-.045,.066], [-50,8,1.13,-.09,.075], [-86,7,1.13,-.068,.074],
    [-106,8,1.06,.026,.057], [-106,9,1,.038,.045],
    [-97,8,1.05,.008,.035], [-90,4,1.26,-.035,.04],
    [-85,0,2.1,-.085,.06], [-81,-4,4.35,-.19,.10],
    [-79,-6,7.05,-.33,.16]
  ]

  function pose(t, width, height, playbackTime = t) {
    const physicalSeconds = Math.max(0, playbackTime - playbackFlight)
    const seconds = Math.max(0,t-flight)
    const k = seconds/step
    const air = ramp(seconds,.4,2.65)
    const lens = lerp(Math.max(1.48,1.22*width/height),width<height?1.24:1.88,ramp(seconds,0,3.55))
    const initial = halfSpan*Math.max(740/600*lens*height/width,490/600*lens)
    const center = sample(path,k)
    const [pan,tilt,range,left,high] = sample(camera,k)
    const yaw = pan*PI/180
    const pitch = (90+(tilt-90)*ramp(seconds,0,1.1))*PI/180
    const cameraScale=lerp(.48,1,ramp(k,12.4,14.9))
    const distance = lerp(initial,range*cameraScale,ramp(seconds,0,2.35))
    const right = [cos(yaw),0,-sin(yaw)]
    const forward = [sin(yaw)*cos(pitch),-sin(pitch),cos(yaw)*cos(pitch)]
    const up = [sin(yaw)*sin(pitch),cos(pitch),cos(yaw)*sin(pitch)]
    const crop = Math.min(1,width/height)
    const eye = center.map((v,j)=>v-distance*forward[j]+left*crop*right[j]+high*up[j])
    const before = sample(path,Math.max(0,k-.32)), after = sample(path,k+.32)
    const dx = after[0]-before[0], dz = after[2]-before[2]
    const course = Math.atan2(dx,dz)*air
    const attack = air*(.22+Math.atan2(after[1]-before[1], Math.hypot(dx,dz))*.36)
    const across = [cos(course),0,-sin(course)]
    const aim = [sin(course)*cos(attack),sin(attack),cos(course)*cos(attack)]
    const normal = [-sin(course)*sin(attack),cos(attack),-cos(course)*sin(attack)]
    const beat = physicalSeconds*23.5 + .72*sin(physicalSeconds*2.1) - 1.2
    const glide=.36+.64*ramp(sin(physicalSeconds*3.05+.6),-.72,.62)
    const amplitude = ramp(seconds,.08,.92)*lerp(1,glide,air)
    const bank = air*(.12*sin(1.7*physicalSeconds)+.13*sin(course-yaw))
    const bug = [...center]
    bug[1]+=air*(.003*sin(beat-.8)+.022*sin(2.8*physicalSeconds))
    bug[0]+=air*.028*across[0]*sin(physicalSeconds*1.8)
    bug[2]+=air*.028*across[2]*sin(physicalSeconds*1.8)
    return {eye, forward, right, up, lens, bug, amplitude, beat, air, bank, aim, across, normal}
  }
  return {duration,sourceDuration,sourceTime,contact,closure,pencilExit,unfold,flight,halfSpan,startX,pageY,ramp,pose}
})()
