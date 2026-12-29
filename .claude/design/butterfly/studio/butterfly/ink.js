function createDrawing() {
  const {
    ramp
  } = motion
  const shoulder = [17, -55]
  const wingCurves = [
    [59, -110, 148, -162, 220, -174],
    [270, -182, 299, -182, 299, -144],
    [299, -119, 291, -98, 286, -77],
    [280, -40, 269, 3, 226, 8],
    [219, 9, 218, 10, 224, 14],
    [240, 30, 251, 45, 245, 61],
    [244, 66, 253, 75, 243, 92],
    [238, 100, 247, 108, 229, 118],
    [221, 123, 229, 139, 199, 147],
    [190, 150, 189, 168, 165, 168],
    [149, 168, 148, 185, 121, 176],
    [105, 174, 79, 190, 57, 164],
    [29, 132, 18, 98, 14, 57]
  ]

  // An arc-length table keeps the point of the pencil on the very end of each stroke.
  function curve(start, segments) {
    const path = new Path2D()
    const samples = [
      [...start, 0]
    ]
    let length = 0
    path.moveTo(...start)
    for (const segment of segments) {
      const [x0, y0] = samples.at(-1)
      const [x1, y1, x2, y2, x3, y3] = segment
      path.bezierCurveTo(...segment)
      for (let i = 1; i <= 48; i++) {
        const u = i / 48,
          v = 1 - u
        const x = v ** 3 * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * x3
        const y = v ** 3 * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * y3
        const [prevX, prevY] = samples.at(-1)
        length += Math.hypot(x - prevX, y - prevY)
        samples.push([x, y, length])
      }
    }

    function point(fraction) {
      const d = length * clamp(fraction)
      let lo = 0,
        hi = samples.length - 1
      while (hi - lo > 1) {
        const middle = (lo + hi) >> 1
        if (samples[middle][2] < d) lo = middle
        else hi = middle
      }
      const a = samples[lo],
        b = samples[hi],
        u = (d - a[2]) / (b[2] - a[2])
      return [mix(a[0], b[0], u), mix(a[1], b[1], u)]
    }
    return {
      path,
      length,
      point
    }
  }

  function reverse(start, segments) {
    return segments.map(([x, y, a, b], i) => [a, b, x, y, ...(i ? segments[i - 1].slice(4) : start)]).reverse()
  }
  const wing = curve(shoulder, wingCurves)
  const returning = curve([14, 57], reverse(shoulder, wingCurves))
  const abdomen = curve([-14, 57], [
    [-12, 96, -10, 127, 0, 135],
    [11, 127, 12, 96, 14, 57]
  ])
  const head = curve(shoulder, [
    [14, -62, 21, -71, 16, -80],
    [9, -96, -10, -96, -16, -80],
    [-21, -71, -14, -62, -17, -55]
  ])
  const thorax = curve(shoulder, [
    [25, -32, 23, -22, 16, -6],
    [11, 9, 15, 37, 14, 57]
  ])
  const antenna = curve([9, -87], [
    [18, -118, 51, -146, 82, -176]
  ])
  const antennaTip = curve([75, -169], [
    [78, -173, 84, -178, 86, -178]
  ])
  const veinPaths = [
    [
      [206, -163],
      [150, -149, 83, -110, 28, -52]
    ],
    [
      [261, -149],
      [190, -147, 135, -125, 45, -62]
    ],
    [
      [260, -132],
      [207, -132, 175, -125, 138, -111]
    ],
    [
      [256, -107],
      [213, -106, 195, -104, 159, -88]
    ],
    [
      [251, -84],
      [199, -99, 121, -90, 26, -46]
    ],
    [
      [245, -63],
      [182, -76, 126, -67, 24, -42]
    ],
    [
      [240, -40],
      [145, -67, 107, -45, 22, -40]
    ],
    [
      [233, -15],
      [134, -45, 75, -36, 23, -36]
    ],
    [
      [222, 5],
      [153, -14, 96, -30, 18, -34]
    ],
    [
      [214, 27],
      [172, 1, 71, -20, 19, -28]
    ],
    [
      [218, 52],
      [148, 10, 84, -4, 18, -23]
    ],
    [
      [215, 76],
      [129, 21, 80, 10, 17, -20]
    ],
    [
      [204, 98],
      [147, 54, 102, 38, 55, 7]
    ],
    [
      [183, 118],
      [128, 68, 72, 43, 17, -14]
    ],
    [
      [155, 135],
      [122, 91, 62, 47, 18, -5]
    ],
    [
      [124, 145],
      [101, 99, 66, 88, 17, 0]
    ],
    [
      [99, 150],
      [75, 90, 54, 101, 15, 5]
    ],
    [
      [70, 147],
      [56, 102, 31, 76, 15, 11]
    ],
    [
      [55, 147],
      [28, 110, 21, 72, 14, 35]
    ]
  ]
  const band = [
    [93, -107, 193, -156, 252, -155],
    [286, -155, 255, -120, 258, -111],
    [255, -97, 260, -92, 252, -82],
    [247, -65, 246, -41, 235, -14],
    [232, -5, 225, 0, 206, 2],
    [215, 24, 226, 40, 218, 61],
    [217, 90, 197, 111, 172, 126],
    [140, 145, 85, 159, 63, 143],
    [39, 120, 21, 81, 16, 22]
  ]
  const border = curve([30, -53], band)
  const veins = veinPaths.map(([pt, seg]) => curve(pt, [seg]).path)
  const spots = [
    [191.1, -159.7, 6.4, 2.7, -0.3],
    [213.4, -166.1, 4.7, 2.3, -0.2],
    [233.6, -169.8, 4.4, 2.3, -0.2],
    [250.6, -171.7, 3, 1.9, 0],
    [275.5, -169.9, 5.8, 3.4, 0.6],
    [292.2, -165, 3.4, 1, 0.9],
    [282.4, -151.1, 5.6, 4, 1.1],
    [296.2, -146.3, 3.7, 1.2, 1.4],
    [283.1, -131.2, 5.2, 3.5, 1.5],
    [295, -127.7, 2.9, 1, -1.5],
    [291.7, -111.8, 3.5, 1.3, -1.6],
    [276.9, -103.8, 6.5, 4, -1.5],
    [287, -92, 4.1, 1.3, -1.3],
    [270.2, -74.7, 6.4, 3.8, -1.5],
    [282.6, -72.3, 3.8, 1.1, -1.5],
    [249.9, -46.5, 2.8, 2.4, -1.4],
    [261.2, -43.3, 5.9, 3.3, -1.2],
    [271, -35.2, 4.7, 1.2, -1.2],
    [251.7, -21.7, 5.6, 3.1, -1.1],
    [261.7, -15.7, 4.4, 1.1, -1],
    [204.4, 13.4, 2.6, 1.9, 1],
    [216.1, 18.5, 4.4, 2.3, 0.9],
    [226.1, 32.6, 4.8, 2.5, 1],
    [240.4, 37.2, 3.5, 0.9, 1],
    [231.8, 51.3, 5.7, 3.1, 1.4],
    [220.7, 48, 2.6, 1.9, 1.4],
    [243.2, 60.6, 6.9, 1.2, -1.6],
    [230.6, 76.2, 6.2, 3.3, -1.4],
    [240.3, 89.9, 6.1, 1.5, -1.2],
    [217.1, 87.2, 2.8, 2.1, -1.4],
    [222.9, 102.3, 5.8, 3.3, -1.1],
    [229.4, 115.8, 4.1, 1.2, -0.7],
    [224.8, 121.4, 3.6, 1.3, -1.1],
    [210.3, 120, 4.8, 3.4, -1.3],
    [199.2, 112.5, 2.3, 2.1, -1.2],
    [192.4, 132.6, 5.8, 3.6, -0.5],
    [200.4, 143.5, 4.4, 1.3, -0.3],
    [192.7, 149, 4.8, 1.3, -0.9],
    [176.7, 142, 4.3, 3.8, -1.4],
    [159.6, 149.9, 5.7, 3.7, -0.2],
    [163.9, 162.9, 4.6, 1.1, 0],
    [154.8, 165.8, 5.4, 1.2, -0.6],
    [140.5, 157.1, 4.3, 3.5, -0.6],
    [121.3, 161.6, 6, 3.6, 0],
    [119.8, 174.2, 3.5, 1.1, 0.1],
    [110.9, 174.5, 5.2, 1.1, -0.3],
    [98.1, 162.2, 4.8, 3.4, 0],
    [79.4, 159.9, 4.6, 2.9, 0.5],
    [77.6, 171.2, 3.4, 0.9, 0.5],
    [65.8, 155.4, 3.7, 2.8, 0.5]
  ].map(([x, y, a, b, angle]) => {
    const path = new Path2D()
    path.ellipse(x, y, a, b, angle, 0, TAU)
    return {
      path,
      size: a
    }
  })
  const hatch = []
  for (let i = 0; i < 165; i++) {
    const u = .16 + .64 * i / 165
    const [x, y] = wing.point(u)
    const v = .015 + .027 * random()
    const path = new Path2D()
    path.moveTo(x, y)
    path.lineTo(x * (1 - v), y - (y + 32) * v)
    hatch.push(path)
  }
  // The missing arc and the nib use the same path and arc length.
  const gap = 122

  function fraction(t) {
    const u = clamp((t - motion.contact) / (motion.closure - motion.contact))
    const finished = .45 * u * u * (3 - 2 * u) + .55 * ramp(u, 0, 1)
    return 1 - gap * (1 - finished) / returning.length
  }

  function nib(t) {
    const [x, y] = returning.point(fraction(t))
    return [-x, y]
  }

  function glint(t) {
    const seconds = t - motion.closure
    if (seconds <= 0 || seconds >= .88) return
    const light = ramp(seconds, 0, .14) * (1 - ramp(seconds, .15, .88))
    ctx.save()
    ctx.translate(-shoulder[0], shoulder[1])
    const ring = ctx.createRadialGradient(0, 0, 0, 0, 0, 44)
    ring.addColorStop(0, '#ffffe8')
    ring.addColorStop(.14, '#ffe596')
    ring.addColorStop(.45, '#ffc75269')
    ring.addColorStop(1, '#ffb32a00')
    ctx.globalAlpha = light
    ctx.fillStyle = ring
    ctx.fillRect(-44, -44, 88, 88)
    ctx.rotate(.18 * seconds)
    for (let i = 0; i < 4; i++) {
      ctx.rotate(PI / 2)
      const ray = new Path2D()
      ray.moveTo(-2, 0)
      ray.lineTo(0, (i % 2 ? 24 : 13) * light)
      ray.lineTo(2, 0)
      ctx.fillStyle = '#fffee2'
      ctx.fill(ray)
    }
    ctx.restore()
  }

  function graphite(t) {
    if (t <= motion.closure) return '#4b4036'
    const wave = 390 * ramp(t, motion.closure, motion.unfold + .08)
    const ink = ctx.createRadialGradient(-17, -55, 0, -17, -55, 480)
    const at = v => clamp((wave + v) / 480)
    ink.addColorStop(0, '#ab6914')
    ink.addColorStop(at(-58), '#bb771a')
    ink.addColorStop(at(-10), '#efae31')
    ink.addColorStop(at(0), '#ffd970')
    ink.addColorStop(at(34), '#4b4036')
    return ink
  }

  function draw(t, radius) {
    const color = graphite(t)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const stroke = (path, width, strength = 1) => {
      ctx.globalAlpha = strength
      line(ctx, path, color, width)
    }
    stroke(head.path, 1.42)
    stroke(abdomen.path, 1.4)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      if (side < 0 && t < motion.closure) {
        ctx.setLineDash([returning.length * fraction(t), returning.length + 10])
      }
      stroke(returning.path, 1.57)
      ctx.setLineDash([])
      stroke(border.path, .93, .8)
      for (const path of veins) stroke(path, .98, .85)
      for (const path of hatch) stroke(path, .61, .45)
      for (const {
          path,
          size
        }
        of spots) stroke(path, size > 4 ? .98 : .74, .86)
      stroke(thorax.path, 1.29, .94)
      stroke(antenna.path, 1.16)
      stroke(antennaTip.path, 3.2)
      const eye = new Path2D()
      eye.ellipse(11, -78, 4.2, 5.6, .24, 0, TAU)
      stroke(eye, .87, .82)
      for (let i = 0; i < 22; i++) {
        const y = -51 + i * 4.4,
          x = 13 + 5 * Math.exp(-((y + 35) ** 2) / 430)
        const hair = new Path2D()
        hair.moveTo(x, y)
        hair.quadraticCurveTo(x - 3, y + 1, x * (.32 + .25 * sin(i)), y + 6)
        stroke(hair, .77, .53)
      }
      ctx.restore()
    }
    for (let i = 0; i < 7; i++) {
      const y = 49 + 10 * i,
        w = 13 - 5 * (i / 6) ** 2
      const path = new Path2D()
      path.moveTo(-w, y);
      path.quadraticCurveTo(0, y + 6, w, y)
      stroke(path, .96, .81)
    }
    ctx.globalAlpha = 1
    glint(t)
    if (radius > 0) {
      // The pigment advances from the thorax along the veins. Feather the graphite
      // away underneath the advancing colour, keeping the outline ahead of it.
      ctx.save()
      ctx.translate(0, -24)
      ctx.scale(1, 1 / .53)
      const inner = max(0, radius - 32)
      const wash = ctx.createRadialGradient(0, 0, inner, 0, 0, radius + 6)
      wash.addColorStop(0, '#000')
      wash.addColorStop(1, '#0000')
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = wash
      ctx.fillRect(-330, -245, 660, 490)
      ctx.restore()
    }
  }

  return {
    draw,
    nib
  }
}
