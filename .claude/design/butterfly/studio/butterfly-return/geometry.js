function buildClassroom() {
  const tint = h => [h >> 16, h >> 8 & 255, h & 255].map(v => v / 255)
  let verts = []
  const groups = []

  function finishGroup(kind = 'solid') {
    const start = groups.at(-1)?.end ?? 0
    const end = verts.length / 9
    if (start === end) return
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity]
    for (let i = start * 9; i < verts.length; i += 9) {
      for (let j = 0; j < 3; j++) {
        lo[j] = min(lo[j], verts[i + j])
        hi[j] = max(hi[j], verts[i + j])
      }
    }
    groups.push({
      start,
      end,
      lo,
      hi,
      kind
    })
  }

  function triangle(a, b, c, h, m) {
    const col = tint(h)
    verts.push(...a, ...col, 0, 0, m, ...b, ...col, 1, 0, m, ...c, ...col, 0, 1, m)
  }

  function quad(a, b, c, d, h, m = 0, w = 1, l = 1, u = 0, v = 0) {
    const col = tint(h)
    for (const [pt, x, y] of [
        [a, u, v],
        [b, u + w, v],
        [c, u + w, v + l],
        [a, u, v],
        [c, u + w, v + l],
        [d, u, v + l]
      ]) verts.push(...pt, ...col, x, y, m)
  }

  function box(x, y, z, w, h, d, color, m = 0, yaw = 0) {
    const f = (i, j, k) => [x + (i * w * cos(yaw) - k * d * sin(yaw)) * .5, y + j * h * .5, z + (k * d * cos(yaw) + i * w *
      sin(yaw)) * .5]
    for (const s of [-1, 1]) {
      quad(f(-1, s, -1), f(1, s, -1), f(1, s, 1), f(-1, s, 1), color, m, w, d)
      quad(f(-1, -1, s), f(1, -1, s), f(1, 1, s), f(-1, 1, s), color, m, w, h)
      quad(f(s, -1, -1), f(s, -1, 1), f(s, 1, 1), f(s, 1, -1), color, m, d, h)
    }
  }

  function orb(x, y, z, w, h, d, color, m = 0, count = 12) {
    const f = (i, j) => {
      const a = TAU * i / count,
        b = PI * (j / 8 - .5);
      return [x + w * cos(a) * cos(b), y + h * sin(b), z + d * sin(a) * cos(b)]
    }
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 8; j++) quad(f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1), color, m)
  }
  const oak = 0xe5b47c,
    ivory = 0xfff8ea,
    blue = 0xa8becd,
    brass = 0xc08d54
  box(0, -.06, 3, 7.5, .12, 12, oak, 2)
  finishGroup()
  box(0, 4.21, 3, 7.6, .18, 12, ivory)
  finishGroup()
  box(0, 2, -1.23, 7.6, 4.4, .22, 0xffefd6)
  box(-3.64, 2, -1.9, .26, 4.4, 1.81, ivory)
  finishGroup()
  box(0, 2, 8.8, 7.6, 4.4, .2, 0xf7e5cd)
  finishGroup()
  box(3.7, 2, 3, .2, 4.5, 12, ivory)
  finishGroup()
  for (const y of [.09, .98, 1.04, 3.91, 3.98, 4.05]) {
    box(0, y, 8.61, 7.4, .055, .12, y < 2 ? blue : ivory)
    for (const s of [-1, 1]) {
      if (s === -1 && y < 2) continue
      box(s * 3.54, y, 3, .14, .055, 11.3, y < 2 ? blue : ivory)
    }
  }
  box(0, .5, 8.65, 7.4, 1, .1, blue)
  for (let i = -3; i <= 3; i++) {
    for (const y of [.21, .85]) box(i, y, 8.57, .82, .025, .048, 0xc0d1db)
    for (const x of [-.4, .4]) box(i + x, .53, 8.57, .025, .65, .048, 0xc0d1db)
  }
  box(0, 2.1, 8.59, 3.92, 1.91, .1, 0x897d67)
  box(0, 2.1, 8.52, 3.87, 1.86, .05, 0xf2f5ee, 3)
  for (const s of [-1, 1]) {
    box(s * 1.94, 2.1, 8.486, .019, 1.889, .029, 0xb7b5af, 22)
    box(0, 2.1 + s * .935, 8.486, 3.89, .02, .029, 0xb7b5af, 22)
    for (const side of [-1, 1]) box(s * 1.932, 2.1 + side * .926, 8.47, .045, .045, .017, 0x666766, 22)
  }
  box(0, 1.16, 8.44, 3.905, .022, .16, 0xb8b8b2, 22)
  box(0, 1.17, 8.363, 3.91, .022, .014, 0xd7d3c9, 22)
  for (const [x, cap] of [
      [-.31, 0x2a4664],
      [-.12, 0x982e33],
      [.082, 0x293535]
    ]) {
    box(x, 1.184, 8.41, .138, .021, .022, 0xf7f1e4)
    box(x + .051, 1.184, 8.41, .038, .023, .023, cap)
  }
  box(.52, 1.19, 8.43, .157, .037, .062, 0x3e5360, 10)
  finishGroup()
  box(-3.64, .42, 3, .23, .84, 12, blue)
  box(-3.64, 3.95, 3, .23, .5, 12, ivory)
  box(-3.52, .855, 3, .52, .085, 12, ivory)
  box(-3.38, .805, 3, .21, .03, 12, 0xe6ded0)
  box(-3.46, .11, 3, .16, .13, 12, blue)
  for (let z = 0; z < 9; z += 1.25) {
    for (const y of [.23, .7]) box(-3.5, y, z, .045, .026, 1.097, 0xc0d1db)
    for (const s of [-1, 1]) box(-3.5, .465, z + s * .538, .045, .488, .025, 0xc0d1db)
  }
  for (let z = 0; z <= 7.5; z += 2.5) {
    for (const s of [-1, 1]) {
      box(-3.59, 2.28, z + s * 1.16, .28, 2.9, .38, ivory)
      box(-3.45, 2.28, z + s * .975, .12, 2.92, .1, 0xf2e5cf)
      box(-3.372, 2.29, z + s * 1.025, .054, 2.82, .036, ivory)
      box(-3.4, 2.296, z + s * 1.099, .044, 2.8, .093, 0xede4d3)
      box(-3.372, 2.299, z + s * 1.16, .045, 2.809, .029, ivory)
      const open = z === 5 || (motion.spread && z === 2.5)
      const angle = open ? s * 1.32 : 0
      const cx = -3.52 + .47 * sin(abs(angle)),
        cz = z + s * (.94 - .47 * cos(angle))
      for (const y of [.94, 1.83, 2.77, 3.65]) box(cx, y, cz, .066, .059, .97, ivory, 0, angle)
      for (const j of [-1, 1]) box(cx - j * .45 * sin(angle), 2.3, cz + j * .45 * cos(angle), .075, 2.78, .07, ivory)
      const hx = cx + .44 * sin(angle) * s,
        hz = cz - .44 * cos(angle) * s
      box(hx + .035 * cos(angle), 2.22, hz + .035 * sin(angle), .05, .14, .037, brass, 14, angle)
      box(hx + .063 * cos(angle), 2.241, hz + .063 * sin(angle), .063, .033, .031, 0x94743e, 14, angle)
      box(hx + .093 * cos(angle), 2.185, hz + .093 * sin(angle), .024, .136, .021, brass, 14, angle)
      for (const y of [2.12, 2.25]) orb(hx + .093 * cos(angle), y, hz + .093 * sin(angle), .014, .016, .014, brass, 14, 8)
      for (const y of [.96, 3.63]) box(cx + .025 * cos(angle), y, cz + .025 * sin(angle), .039, .021, .88, 0xe8d8bc, 0,
        angle)
    }
  }
  finishGroup()
  quad([-16, 60, 35], [-16, 60, -10], [-16, -40, -10], [-16, -40, 35], ivory, 4)
  quad([-16, 60, -10], [3, 60, -10], [3, -40, -10], [-16, -40, -10], ivory, 4)

  finishGroup()
  const covers = [0x28394d, 0x65744a, 0x984f35, 0x72889a]

  function book(x, y, z, index, yaw, thickness = .031, scale = 1) {
    const base = covers[index]
    const col = tint(base)
    const point = (a, b, c) => [x + scale * (a * cos(yaw) - c * sin(yaw)), y + b, z + scale * (c * cos(yaw) + a * sin(yaw))]
    for (const top of [false, true]) {
      const level = top ? thickness - .002 : .002
      for (const [a, b, c] of(z < .4 && x < 0 ? models.cover : models.coverFar)) {
        const u = (index % 3 + .5 + a / .225) / 3,
          v = (Math.floor(index / 3) + .5 - b / .289) / 2
        verts.push(...point(a, level + c * .8, b), ...col, u, v, top ? 13 : 10)
      }
    }
    const h = (thickness - .008) / 3
    for (let i = 0; i < 3; i++) {
      box(x, y + .004 + h * (i + .5), z, (.21 - (i === 1 ? .0019 : 0)) * scale, h, .27 * scale, i === 0 ? 0xe5cfad :
        0xfaebd2, 12, yaw)
    }
    const edge = (a, b, bias = 0) => point(-.104 - .009 * sin(a * PI) - bias, thickness * a, b)
    for (let i = 0; i < 8; i++) {
      const a = i / 8, b = (i + 1) / 8
      quad(edge(a, -.138), edge(a, .138), edge(b, .138), edge(b, -.138), base, 10)
      if (index !== 0 || x > 3) continue
      for (const z of [-.114, -.109, .112]) {
        quad(edge(a, z, .0003), edge(a, z + .0013, .0003), edge(b, z + .0013, .0003), edge(b, z, .0003), 0xb69b68, 14)
      }
    }
    if (index > 1 || x > 3) return
    const length = .032 + .009 * sin(z * 8 + x)
    const tail = (d, u, h) => point(-.052 + .24 * d + u, h, -.135 - d - u * .36)
    const ribbon = index ? 0x9d432b : 0xca9349
    const drop = d => .0006 + thickness * .51 * (1 - motion.ramp(d, .004, length))
    for (let i = 0; i < 6; i++) {
      const a = i * length / 6, b = (i + 1) * length / 6
      quad(tail(a, 0, drop(a)), tail(a, .011, drop(a)), tail(b, .011, drop(b)), tail(b, 0, drop(b)), ribbon, 10)
    }
  }

  function pencil(x, z, yaw, paint) {
    const radius = .0052
    const rings = [[-.091, 1], [.058, 1], [.064, 1], [.068, 1], [.085, .27], [.091, 0]]
    const colours = [paint, brass, paint, 0xf3cb98, 0x363438]
    const point = (index, side) => {
      const [length, size] = rings[index]
      const angle = side * PI / 3
      const dx = radius * size * cos(angle)
      return [x + dx * cos(yaw) - length * sin(yaw), .7996 + radius * size * sin(angle), z + dx * sin(yaw) + length * cos(yaw)]
    }
    for (let j = 0; j < 6; j++) {
      triangle([x + .091 * sin(yaw), .7996, z - .091 * cos(yaw)], point(0, j), point(0, j + 1), paint, 0)
      for (let i = 0; i < colours.length; i++) {
        quad(point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), colours[i], i === 1 ? 14 : 0)
      }
    }
  }

  function sketchbook(x, z, yaw, slot) {
    const pt = (a, b, c) => [x + a * cos(yaw) - c * sin(yaw), .795 + b, z + c * cos(yaw) + a * sin(yaw)]
    box(x, .797, z, .414, .004, .266, 0x405344, 10, yaw)
    for (const s of [-1, 1]) {
      const edge = (u, v) => pt(s * u * .201, .014 + .011 * sin(PI * u ** .49), v * .128)
      box(...pt(.1 * s, .008, 0), .198, .009, .252, 0xf5ebd7, 12, yaw)
      for (let i = 0; i < 14; i++) {
        const a = i / 14,
          b = (i + 1) / 14
        if (slot === 13 && s > 0) {
          quad(edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1), ivory, 24, .32 / 14, .48, .671 + .32 * a, .51)
        } else {
          const style = slot === 6 ? 27 : 30
          quad(edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1), ivory, style, s / 14, 1, (s < 0 ? 1 : 0) + s * a, 0)
        }
        for (const end of [-1, 1]) {
          quad(pt(s * a * .201, .004, .128 * end), pt(s * b * .201, .004, .128 * end), edge(b, end), edge(a, end), 0xf2e5ce,
            12)
        }
      }
    }
  }

  // The whole chair, including its bent tubular frame, uses the same local axes.
  // Its front faces the desk at positive z.
  function chair(x, z, yaw, blueSeat) {
    const ca = cos(yaw),
      sa = sin(yaw)
    const local = (u, y, v) => [x + ca * u - sa * v, y, z + sa * u + ca * v]
    const backZ = (u, y) => -.213 + .65 * u * u - .14 * (y - .66)
    const metal = 0xe6e1d4
    const rubber = 0x5c5145

    function tube(a, b, r, color, sides = 8) {
      const axis = b.map((v, i) => v - a[i])
      const normal = abs(axis[1]) > abs(axis[0]) ? [1, 0, 0] : [0, 1, 0]
      const perpendicular = ([l, m, n], [p, q, t]) => {
        const v = [m * t - n * q, n * p - l * t, l * q - m * p]
        const scale = r / Math.hypot(...v)
        return v.map(t => t * scale)
      }
      const u = perpendicular(axis, normal),
        v = perpendicular(axis, u)

      function ring(o, i) {
        const angle = TAU * i / sides
        return local(...o.map((m, k) => m + u[k] * cos(angle) + v[k] * sin(angle)))
      }
      for (let i = 0; i < sides; i++) {
        quad(ring(a, i), ring(a, i + 1), ring(b, i + 1), ring(b, i), color)
      }
    }
    for (const side of [-1, 1]) {
      const u = side * .174
      for (const rear of [-1, 1]) {
        const end = [side * .204, .023, rear < 0 ? -.239 : .201]
        tube([u, .434, rear * .159], end, .016, metal)
        tube(end, [end[0], .001, end[2]], .017, rubber)
      }
      tube([u, .429, .169], [u, .429, -.225], .016, metal)
      tube([u, .429, -.212], [u, .774, backZ(u, .774) - .014], .0145, metal)
      const screw = local(u, .765, backZ(u, .765) - .026)
      orb(...screw, .012, .012, .012, 0xaa895b, 14, 6)
    }
    for (const edge of [-1, 1]) tube([-.174, .429, edge * .143], [.174, .429, edge * .143], .014, metal)
    // Closed bent plywood shells with round corners and visible laminated edges.
    function shell(back, width, height, roundness, thickness, color, material) {
      const rows = [-1, -.967, -.89, -.735, -.4, 0, .4, .735, .89, .967, 1]
      const cols = 8

      function point(i, j, side) {
        const d = rows[j] * height / 2
        const edge = max(0, abs(d) - (height / 2 - roundness))
        const w = width / 2 - roundness + Math.sqrt(max(0, roundness ** 2 - edge ** 2))
        const u = (i / cols * 2 - 1) * w
        const h = .812 + d
        return back ? local(u, h, backZ(u, h) + side * thickness / 2)
          : local(u, .453 + .19 * u * u - .015 * Math.pow(abs(d) / .216, 6) + side * thickness / 2, d)
      }
      const edgeColor = blueSeat && back ? 0x486076 : 0xc79560
      for (let j = 0; j < rows.length - 1; j++) {
        for (let i = 0; i < cols; i++) {
          for (const side of [-1, 1]) {
            quad(point(i, j, side), point(i + 1, j, side), point(i + 1, j + 1, side), point(i, j + 1, side), color,
              material, width / cols, (rows[j + 1] - rows[j]) * height / 2, i * width / cols, (rows[j] + 1) * height / 2)
          }
        }
        for (const i of [0, cols]) quad(point(i, j, -1), point(i, j, 1), point(i, j + 1, 1), point(i, j + 1, -1), edgeColor)
      }
      for (const j of [0, rows.length - 1])
        for (let i = 0; i < cols; i++) {
          quad(point(i, j, -1), point(i, j, 1), point(i + 1, j, 1), point(i + 1, j, -1), edgeColor)
        }
    }
    shell(false, .484, .432, .055, .026, oak, 1)
    shell(true, .5, .317, .064, blueSeat ? .038 : .026, blueSeat ? 0x688394 : oak, blueSeat ? 10 : 1)
  }
  const {
    desk,
    teachersDesk
  } = joinery({
    quad,
    triangle,
    box
  })
  // Bottom to top. Leave the starting sketch and the landing spread clear.
  const stacks = {
    3: [0, 3], 5: [2, 1], 7: [0], 9: [3], 10: [1], 12: [3, 0], 15: [2], 17: [1], 18: [0, 3]
  }
  for (let i = 0; i < 5; i++) {
    const z = i * 1.48
    for (const x of [-1.59, 1.59]) {
      finishGroup()
      desk(x, z, i)
      for (const s of [-1, 1]) {
        const seat = x + s * .54,
          angle = .072 * sin(x * 11 + i * 3 + s * 3.7)
        const center = z - .548 + .024 * cos(i * 27 + s * 4)
        chair(seat, center, angle, (i + (x > 0 ? 1 : 0) + s) % 3 === 0)
        const slot = i * 4 + (x > 0 ? 2 : 0) + (s > 0 ? 1 : 0)
        const bx = seat + .115 * sin(slot * 8.1) - (slot === 5 ? .115 : 0),
          bz = z + .067 * cos(slot * 7.6)
        if (slot === 5) pencil(bx - .191, bz - .013, -.37, 0x2a4551)
        if (slot === 13) pencil(bx + .246, bz, .085, 0xbf8037)
        if (slot === 6 || slot === 13 || slot === 19) {
          sketchbook(bx, bz, angle * 2, slot)
          continue
        }
        if (!stacks[slot]) continue
        const [bottom, top] = stacks[slot]
        const thick = .026 + .008 * cos(slot * 3.1)
        book(bx, .795, bz, bottom, angle * 2, thick, 1 + .067 * sin(slot))
        if (top === undefined) continue
        const offset = .021 * sin(slot * 2.8)
        book(bx + offset, .795 + thick, bz + .017 * cos(slot), top, angle + 13 * offset, .023, .86 + .052 * sin(slot * 3))
      }
    }
  }
  finishGroup()
  const startX = motion.startX,
    leafWidth = .22
  const binding = startX - leafWidth * .5
  for (const sign of [-1, 1]) {
    const page = (u, v) => [binding + sign * leafWidth * u, .819 - .0016 * Math.exp(-u * 33), .156 * (1 - 2 * v)]
    for (let i = 0; i < 40; i++) {
      const u = i / 40,
        d = 1 / 40
      quad(page(u, 0), page(u + d, 0), page(u + d, 1), page(u, 1), ivory, 7, d, 1, u, 0)
    }
  }
  finishGroup('paper')
  for (const sign of [-1, 1]) {
    const x = binding + sign * leafWidth * .5
    box(x, .808, 0, leafWidth - .003, .015, .313, 0xffe6bc, 12)
  }
  box(binding, .798, 0, 2 * leafWidth + .015, .006, .324, 0x3e4d60, 10)
  book(-.69, .795, -.012, 2, -.11, .037)
  book(-.68, .832, -.016, 0, .052, .022, .89)
  pencil(-1.87, .02, -.21, 0x233d4b)

  finishGroup()
  teachersDesk()
  chair(-1.52, 8.084, PI - .18, true)
  book(-.77, .8725, 7.44, 0, -.08)
  book(-.775, .9035, 7.44, 1, .14, .026, .92)
  finishGroup()
  buildBotany({
    quad,
    triangle,
    finishGroup
  })
  const mapZ = 5.52
  box(3.548, 2.43, mapZ, .083, 1.94, 3.04, 0x784c2c, 1)
  box(3.494, 2.43, mapZ, .034, 1.89, 2.99, brass, 14)
  box(3.472, 2.43, mapZ, .022, 1.83, 2.93, 0xfff0cc)
  box(3.455, 2.43, mapZ, .018, 1.72, 2.82, brass, 14)
  quad([3.44, 3.27, mapZ + 1.39], [3.44, 3.27, mapZ - 1.39], [3.44, 1.59, mapZ - 1.39], [3.44, 1.59, mapZ + 1.39], ivory, 8,
    .493, .493, .003, .504)
  finishGroup()
  buildLibrary({
    box,
    quad,
    book,
    finishGroup
  })
  for (const y of [.09, .98, 1.04]) {
    box(0, y, -1.03, 7.3, .055, .09, blue)
  }
  box(0, .5, -1.064, 7.38, .999, .105, blue)
  for (let i = -3; i <= 3; i++) {
    for (const y of [.21, .85]) box(i, y, -.985, .82, .025, .048, 0xc0d1db)
    for (const x of [-.4, .4]) box(i + x, .53, -.985, .025, .65, .048, 0xc0d1db)
  }
  finishGroup()
  for (let z = 1; z < 9; z += 3.1) {
    box(0, 3.85, z, .014, .61, .014, brass)
    orb(0, 3.49, z, .345, .148, .345, ivory, 6, 24)
    orb(0, 3.633, z, .051, .035, .051, brass)
  }
  finishGroup()
  if (motion.spread) buildReturn({
    quad,
    box,
    finishGroup
  })
  return {
    vertices: new Float32Array(verts),
    groups
  }
}
