function joinery({
  quad,
  triangle,
  box
}) {
  const oak = [0xe3b583, 0xe9bb88, 0xe5b682, 0xe7be91, 0xdfb07b]
  const steel = 0xe6e1d4
  const feet = 0x5d5651
  const metal = 22

  // The bullnose is part of the top, so its highlights follow the rounded corners.
  function top(x, y, z, w, d, h, tone, radius = .052) {
    const edge = .007
    const profile = [
      [edge, 0],
      [.002, edge * .29],
      [0, edge],
      [0, h - edge],
      [.002, h - edge * .29],
      [edge, h]
    ]
    const points = []
    for (let i = 0; i < 4; i++) {
      const ox = x + (i === 0 || i === 3 ? 1 : -1) * (w * .5 - radius)
      const oz = z + (i < 2 ? 1 : -1) * (d * .5 - radius)
      for (let j = 0; j <= 5; j++) {
        const phi = (i + j / 5) * PI * .5
        points.push(profile.map(([r, a]) => [ox + (radius - r) * cos(phi), y - a, oz + (radius - r) * sin(phi)]))
      }
    }
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length]
      triangle([x, y, z], a[0], b[0], tone, 21)
      triangle([x, y - h, z], b.at(-1), a.at(-1), 0xa67549, 21)
      for (let j = 0; j < profile.length - 1; j++) {
        quad(a[j], b[j], b[j + 1], a[j + 1], tone, 21)
      }
    }
  }

  function frame(x, z) {
    const path = []
    const bend = .09,
      span = .249,
      level = .709
    const side = sign => {
      const a = sign * PI / 2
      path.push([span * sign, .011, a, .021, feet], [span * sign, .033, a, .023, feet],
        [span * sign, .045, a, .023, feet], [span * sign, .048, a, .021, steel],
        [span * sign, .054, a, .021, steel], [span * sign, .057, a, .022, steel])
    }
    side(-1)
    for (const s of [-1, 1]) {
      for (let j = 0; j <= 6; j++) {
        const a = ((j / 6) + (s - 1) * .5) * PI * .5
        path.push([(span - bend) * s + bend * sin(a), level - bend * (1 - cos(a)), a, .022, steel])
      }
    }
    const upright = path.length
    side(1)
    path.push(...path.splice(upright).reverse())
    const edges = 10

    function ring([offset, y, t, r], i) {
      const a = TAU * i / edges
      return [x + r * cos(a), y + r * cos(t) * sin(a), z + offset + r * sin(t) * sin(a)]
    }
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1],
        b = path[j]
      for (let i = 0; i < edges; i++) {
        quad(ring(a, i), ring(a, i + 1), ring(b, i + 1), ring(b, i), a[4], metal)
      }
    }
    for (const s of [-1, 1]) {
      box(x, .739, z + .13 * s, .074, .025, .065, steel, metal)
      box(x, .006, z + span * s, .036, .012, .036, feet, metal)
    }
  }

  function desk(x, z, row) {
    top(x, .795, z, 2.21, .65, .046, oak[(row + (x < 0 ? 2 : 0)) % oak.length])
    for (const s of [-1, 1]) {
      frame(x + .995 * s, z)
      box(x + .927 * s, .70, z, .023, .09, .499, 0xc89059, 1)
      box(x, .725, z + .225 * s, 1.98, .039, .037, steel, metal)
    }
    // Two shallow open shelves are recessed under the slab.
    box(x, .674, z + .221, 1.844, .058, .027, 0xb48455, 1)
    box(x, .693, z, .023, .087, .475, 0xaf7541, 1)
    box(x, .652, z, 1.869, .017, .493, 0xc8945b, 1)
    box(x, .654, z - .246, 1.86, .016, .005, 0xe2b07c, 1)
  }

  function teachersDesk() {
    const x = -1.4,
      z = 7.45
    top(x, .8725, z, 1.88, .84, .061, 0xdeaf7b, .039)
    box(x, .798, z, 1.835, .027, .79, 0xb27b43, 1)
    box(x, .593, z - .32, 1.684, .39, .042, 0xd19c63, 23)
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        box(x + s * .855, .426, z + k * .339, .068, .756, .069, 0xdaaa73, 23)
        box(x + s * .855, .037, z + k * .339, .069, .056, .07, 0xa77b4b, 14)
        box(x + s * .855, .006, z + k * .339, .060, .012, .059, 0x443329)
      }
      box(x + s * .846, .59, z, .055, .399, .675, 0xd6a169, 23)
      box(x + s * .784, .59, z - .347, .026, .325, .013, 0xe5b67c, 23)
    }
    for (const y of [.431, .749]) box(x, y, z - .347, 1.59, .024, .013, 0xe2b57f, 1)
    box(x, .392, z - .323, 1.66, .018, .062, 0xb9804e, 1)
    box(x, .374, z - .321, 1.68, .016, .059, 0xe1b182, 1)
    box(-1.17, .878, 7.53, .506, .011, .293, 0x98938a, 22)
    box(-1.17, .884, 7.41, .462, .009, .023, 0x56514d, 22)
    const lid = (u, v, t) => [-1.17 + u, .887 + v + .16 * t, 7.41 - .16 * v + t]
    for (const s of [-1, 1]) {
      const a = .006 * s,
        b = .251 * s
      quad(lid(-.251, 0, a), lid(.251, 0, a), lid(.251, .333, a), lid(-.251, .333, a), s < 0 ? 0x988b7e : 0x34322f, 22)
      quad(lid(b, 0, -.006), lid(b, 0, .006), lid(b, .333, .006), lid(b, .333, -.006), 0xd6c6b7, 22)
    }
    quad(lid(-.251, .333, -.006), lid(.251, .333, -.006), lid(.251, .333, .006), lid(-.251, .333, .006), 0xd6c6b7, 22)
  }
  return {
    desk,
    teachersDesk
  }
}
