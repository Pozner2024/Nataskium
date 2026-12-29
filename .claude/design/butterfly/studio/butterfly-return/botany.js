// Centimetre-scale variations are seeded. Changing the playhead never changes a plant.
function buildBotany({
  quad,
  triangle,
  finishGroup
}) {
  let seed = 381847
  const rnd = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const between = (a, b) => a + (b - a) * rnd()
  const pick = palette => palette[Math.floor(rnd() * palette.length)]
  const add = ([x, y, z], [dx, dy, dz], k = 1) => [x + dx * k, y + dy * k, z + dz * k]
  const polar = (angle, rise = 0) => [cos(angle), rise, sin(angle)]
  const unit = a => {
    const d = Math.hypot(...a) || 1
    return a.map(v => v / d)
  }
  const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]

  function ceramic(x, z, profile, color, mat = 16, count = 52) {
    const ring = (i, a) => [x + profile[i][0] * cos(a), profile[i][1], z + profile[i][0] * sin(a)]

    function slope(i) {
      const [x0, y0] = profile[max(i - 1, 0)]
      const [x1, y1] = profile[min(i + 1, profile.length - 1)]
      return Math.atan2(x0 - x1, y1 - y0)
    }
    for (let i = 0; i < profile.length - 1; i++) {
      const s = slope(i),
        d = slope(i + 1) - s
      for (let j = 0; j < count; j++) {
        const a = TAU * j / count,
          b = TAU * (j + 1) / count
        quad(ring(i, a), ring(i, b), ring(i + 1, b), ring(i + 1, a), color, mat, 1 / count, d, j / count, s)
      }
    }
  }

  function branch(a, b, r0, r1, color, mat = 17, sides = 6) {
    const axis = unit(add(b, a, -1))
    const u = unit(cross(axis, abs(axis[1]) > .9 ? [1, 0, 0] : [0, 1, 0]))
    const v = cross(u, axis)
    const circle = (p, r, i) => add(add(p, u, r * cos(i * TAU / sides)), v, r * sin(i * TAU / sides))
    for (let i = 0; i < sides; i++) {
      quad(circle(a, r0, i), circle(a, r0, i + 1), circle(b, r1, i + 1), circle(b, r1, i), color, mat, 1 / sides, 1, i /
        sides, 0)
    }
  }

  function blade(root, angle, rise, len, width, color) {
    const axis = unit(polar(angle, rise))
    const transverse = unit(polar(angle + PI / 2, between(-.76, .76)))
    const tip = add(root, axis, len)
    tip[1] -= width * between(.1, .65)
    const a = add(root, axis, len * .33),
      b = add(root, axis, len * .71)
    a[1] += width * .36
    b[1] += width * .27
    for (const s of [-1, 1]) {
      const left = add(a, transverse, s * width)
      const right = add(b, transverse, s * width * .73)
      left[1] -= width * .27
      right[1] -= width * .31
      triangle(root, left, a, color, 18)
      quad(a, left, right, b, color, 18)
      triangle(tip, right, b, color, 18)
    }
  }

  const x = 2.19,
    z = 7.68
  const potColor = 0xcab497
  ceramic(x, z, [
    [.17, .002],
    [.20, .005],
    [.218, .014],
    [.226, .035],
    [.237, .059],
    [.239, .069],
    [.236, .081],
    [.226, .081],
    [.215, .065],
    [.203, .048],
    [0, .048]
  ], 0xbd9870)
  ceramic(x, z, [
    [.174, .047],
    [.191, .053],
    [.197, .072],
    [.197, .082],
    [.206, .089],
    [.239, .156],
    [.266, .24],
    [.277, .327],
    [.273, .405],
    [.257, .461],
    [.253, .471],
    [.254, .479],
    [.251, .485],
    [.247, .49],
    [.247, .504],
    [.252, .515],
    [.267, .522],
    [.272, .536],
    [.27, .553],
    [.261, .56],
    [.245, .561],
    [.236, .55],
    [.234, .535],
    [.234, .472]
  ], potColor)
  ceramic(x, z, [
    [.238, .495],
    [.155, .504],
    [.067, .509],
    [0, .51]
  ], 0x59422b, 17, 28)
  for (let i = 0; i < 92; i++) {
    const a = TAU * rnd(),
      r = between(.045, .222),
      size = between(.004, .023)
    const c = [x + r * cos(a), .508 - r * .041, z + r * sin(a)]
    const p = j => add(c, polar(a + j * 1.57, between(-.25, .25)), size)
    quad(p(0), p(1), p(2), p(3), pick([0x47361e, 0x89724b, 0x685133, 0x5c5229]), 17)
  }
  finishGroup()
  const bark = [0x715338, 0x805e40, 0x684d34, 0x886b49]
  const sage = [0x647537, 0x7d8945, 0x69763a, 0x57672b, 0x98a355, 0x859e53, 0x879149]
  const dark = [0x414f22, 0x475323, 0x6a752d, 0x52632b, 0x727d36]
  const spine = [
    [0, .49, 0, .052],
    [-.021, .64, .016, .042],
    [-.013, .84, .026, .034],
    [.027, 1.08, -.027, .030],
    [.018, 1.30, -.024, .026],
    [-.062, 1.49, .008, .021],
    [-.064, 1.73, .053, .015],
    [-.018, 1.91, .039, .013],
    [.057, 2.1, .021, .008],
    [.088, 2.34, .04, .004]
  ]
  const base = i => [spine[i][0] + x, spine[i][1], spine[i][2] + z]
  for (let i = 1; i < spine.length; i++) {
    branch(base(i - 1), base(i), spine[i - 1][3], spine[i][3], 0x72583e, 17, 12)
  }
  for (let i = 0; i < 6; i++) branch(base(1), add(base(0), polar(i * 2.4), .088), .021, .009, 0x74593b)

  function shoot(a, heading, reach, rise, bright) {
    const dir = polar(heading, rise)
    const mid = add(a, dir, reach * .51)
    const tip = add(mid, polar(heading + between(-.24, .24), rise + .25), reach * .49)
    branch(a, mid, .0028, .0018, 0x706b3a, 17, 4)
    branch(mid, tip, .0019, .0007, 0x737542, 17, 4)
    for (let j = 0; j < 6; j++) {
      const f = .17 + j * .154
      const root = f < .5 ? add(a, add(mid, a, -1), 2 * f) : add(mid, add(tip, mid, -1), 2 * f - 1)
      for (const sign of [-1, 1]) {
        const theta = heading + sign * between(.25, 1.79)
        const size = between(.068, .135) * (1 - .028 * j)
        blade(root, theta, between(-.67, 1.25) + j * .045, size, size * between(.095, .157), pick(bright ? sage : dark))
      }
    }
    blade(tip, heading, rise + .9, .069, .009, pick(sage))
  }
  for (let i = 0; i < 17; i++) {
    const jointIndex = 3 + Math.floor(i * .36)
    const start = add(base(jointIndex), add(base(jointIndex + 1), base(jointIndex), -1), .16 + (i % 3) * .33)
    const a = i * 2.4 + .31
    const span = between(.29, .57) * (i > 12 ? .72 : 1)
    const rise = between(.2, .48)
    const joint = add(start, polar(a), span * .54)
    joint[1] += rise * .36
    const end = add(joint, polar(a + between(-.43, .43)), span * .46)
    end[1] += rise * .64
    const bend = add(start, add(joint, start, -1), .48)
    bend[1] -= between(.009, .051)
    bend[0] += between(-.032, .037)
    branch(start, bend, .013, .011, pick(bark))
    branch(bend, joint, .011, .008, pick(bark))
    branch(joint, end, .008, .004, pick(bark))
    const infill = add(bend, polar(a - .85, 1.21), .122)
    branch(bend, infill, .006, .003, pick(bark))
    shoot(infill, a - 1.42, .156, between(.3, 1.35), false)
    shoot(infill, a + .21, .133, .81, true)
    for (let j = 0; j < 4; j++) {
      const angle = a + between(.43, 1.12) * (j % 2 ? 1 : -1)
      const root = add(joint, add(end, joint, -1), j / 3)
      const twig = add(root, polar(angle, between(.19, 1.5)), between(.093, .183))
      branch(root, twig, .0046, .002, pick(bark), 17, 4)
      shoot(twig, angle, between(.123, .203), between(-.15, 1.42), twig[1] > 2.1 || twig[0] < x)
      shoot(add(twig, add(root, twig, -1), .35), angle + between(-1.5, 1.5), between(.09, .17), between(-.36, 1.28), rnd() <
        .33)
    }
    shoot(end, a, .17, .68, true)
    shoot(joint, a + 1.6, .15, 1.35, false)
    if (i % 4 === 3) finishGroup()
  }
  finishGroup()

  // The cut stems splay inside the glass and cross at the narrowest ring.
  const cx = -2.04,
    cz = 7.42
  const greens = [0x3a562a, 0x4d6937, 0x567743, 0x6a8249, 0x3b6535]
  const lilacs = [
    [0x80538c, 0xa57bb3, 0xbb91c5, 0xc8a5d7, 0xe4c6e7],
    [0x654075, 0x8a5fa2, 0xa278b8, 0xb797ce, 0xccb0df],
    [0x9b729f, 0xb78fbd, 0xd2b0d7, 0xe1c7e4, 0xf0ddeb]
  ]

  // A lilac leaf has a heart-shaped base, broad shoulders and a tapered tip.
  function lilacLeaf(root, angle, rise, len, tone) {
    const axis = unit(polar(angle, rise))
    const across = unit(polar(angle + PI / 2, between(-.45, .45)))
    const widths = [0, .84, 1, .90, .60, .27, 0]
    const leafPoint = (i, side) => {
      const t = i / 6
      const p = add(add(root, axis, len * t), across, side * len * .39 * widths[i])
      p[1] += len * (.11 * sin(PI * t) - side * side * .065 * widths[i])
      return p
    }
    for (let i = 0; i < 6; i++)
      for (const side of [-1, 1])
        quad(leafPoint(i, 0), leafPoint(i, side), leafPoint(i + 1, side), leafPoint(i + 1, 0), tone, 32, side * .5, 1 / 6, .5, i / 6)
  }

  function panicle(a, axis, span, swatch) {
    const u = unit(cross(axis, [0, 0, 1])),
      v = cross(axis, u)
    const around = t => add(u.map(x => x * cos(t)), v, sin(t))
    branch(a, add(a, axis, span), .005, .0015, 0x837244, 17, 5)
    for (let i = 0; i < 152; i++) {
      const f = (i + .01) / 152
      const t = i * 2.39996 + between(-.45, .45)
      const r = span * (.040 + .35 * Math.pow(1 - f, .65)) * between(.66, 1.10) * (.86 + .14 * sin(3 * t + f * 15))
      const flower = add(add(a, axis, span * f), around(t), r)
      const size = between(.0100, .0170) * (1 - .37 * f * f)
      const horizontal = around(t + PI / 2)
      const vertical = unit(add(axis, around(t), -f * .56 + between(-.75, .75)))
      const point = (i, j) => add(add(flower, horizontal, i * size), vertical, j * size)
      const shade = min(4, Math.floor(rnd() * 3.8 + (1 - f) * .68))
      const bud = f > .71 && i % 3 !== 0
      quad(point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), swatch[bud ? min(2, shade) : shade], bud ? 33 : 20)
    }
  }
  for (let i = 0; i < 13; i++) {
    const heading = 2.4 * i - .7
    const bottom = add([cx, .899, cz], polar(heading), between(-.057, -.021))
    const neck = add([cx, 1.089, cz], polar(heading + .23), between(.011, .040))
    const span = between(.17, .245)
    const extent = i < 4 ? between(.18, .28) : i < 9 ? between(.10, .19) : between(.02, .10)
    const head = add([cx, 1.49 - extent * .83 + between(-.1, .04), cz], polar(heading), extent)
    branch(bottom, neck, .0043, .0033, pick(greens))
    branch(neck, head, .0033, .0027, 0x6d7734)
    for (let j = 0; j < 5; j++) {
      const root = add(neck, add(head, neck, -1), between(.23, .93))
      const theta = heading + between(-1.39, 1.39)
      const len = between(.062, .119)
      const start = add(root, polar(theta, .55), .033)
      branch(root, start, .002, .0016, 0x6e8136, 17, 4)
      lilacLeaf(start, theta, between(-.67, .74), len * 1.12, pick(greens))
    }
    const axis = unit(polar(heading + between(-.41, .41), .21 + (.28 - extent) * 7))
    panicle(head, axis, span, lilacs[(i * 5 + Math.floor(i / 3)) % 3])
  }
  finishGroup('flowers')
  ceramic(cx, cz, [
    [.064, .873],
    [.076, .879],
    [.080, .89],
    [.086, .908],
    [.095, .945],
    [.097, .988],
    [.089, 1.025],
    [.071, 1.055],
    [.056, 1.079],
    [.055, 1.093],
    [.061, 1.102],
    [.061, 1.107],
    [.058, 1.110],
    [.054, 1.107],
    [.053, 1.102]
  ], 0xc0d4ca, 19)
  ceramic(cx, cz, [
    [.095, .985],
    [.087, .982],
    [.0, .982]
  ], 0xc0d4ca, 19, 32)
  finishGroup('glass')
  if (!motion.spread) return

  // Two chestnut boughs extend into the courtyard, in front of the distant houses.
  const chestnut = [0x758132, 0x526324, 0x8c9737, 0x939d41, 0x596324, 0x40531c, 0x6c7f26]

  function leaflet(base, heading, elevation, len, tone) {
    const axis = unit(polar(heading, elevation))
    const across = unit(polar(heading + PI * .5, between(-.86, .8)))
    const width = between(.153, .215) * len
    const arc = between(.04, .137)
    const profile = [0, .41, .82, 1, .89, .53, 0]
    const point = (i, s) => {
      const v = i / 6
      const p = add(add(base, axis, v * len), across, s * width * profile[i])
      p[1] += len * (arc * sin(v * PI) - .12 * v * v - .037 * abs(s) * profile[i])
      return p
    }
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) {
        quad(point(i, 0), point(i, s), point(i + 1, s), point(i + 1, 0), tone, 31, s * .5, 1 / 6, .5, i / 6)
      }
  }

  function fan(base, heading, size, up) {
    const end = add(base, polar(heading, up), size * .69)
    branch(base, end, .0031, .0018, 0x657032, 17, 4)
    for (let i = -2; i <= 2; i++) {
      const len = size * (1.12 - .13 * abs(i))
      leaflet(end, heading + .56 * i, between(-.27, .53) + up * .37, len, pick(chestnut))
    }
  }

  function bough(base, heading, rise, reach) {
    const lower = base[1] < 2
    const fork = add(base, polar(heading + 2.75, lower ? -1.5 : 2), .826)
    const trunk = add(fork, polar(heading + 3.26, lower ? -3.7 : 3.75), 1.53)
    branch(trunk, fork, .102, .069, 0x625139, 17, 8)
    branch(fork, base, .069, .048, 0x654b36, 17, 8)
    for (let i = 0; i < 9; i++) {
      const a = heading + 1.236 * (i % 2 ? 1 : -1) + .3 * sin(i)
      const root = add(fork, add(base, fork, -1), i * .123)
      const twig = add(root, polar(a, .36), between(.269, .644))
      branch(root, twig, .013, .0035, 0x645035, 17, 6)
      fan(twig, a, .18, .28)
      fan(add(root, add(twig, root, -1), .6), a - .82, .169, .38)
    }
    const elbow = add(base, polar(heading, rise), reach * .47)
    const end = add(elbow, polar(heading + .14, rise + .22), reach * .53)
    branch(base, elbow, .048, .027, 0x655337, 17, 9)
    branch(elbow, end, .029, .012, 0x7d6943, 17, 6)
    for (let i = 0; i < 11; i++) {
      const a = heading + (i % 2 ? 1 : -1) * between(.4, 1.43)
      const root = add(elbow, add(end, elbow, -1), i * .1)
      const twig = add(root, polar(a, between(.19, 1.03)), between(.17, .55))
      branch(root, twig, .009, .0024, 0x726034, 17, 5)
      for (let j = 0; j < 5; j++) {
        const point = add(root, add(twig, root, -1), .29 + .17 * j)
        fan(point, a + between(-1.6, 1.6), between(.118, .22), between(-.54, .79))
      }
    }
    finishGroup()
  }
  bough([-8.45, -.66, 1.16], .32, .728, 2.25)
  bough([-9.7, .035, 3.8], -.44, .49, 2.48)
  bough([-8.87, 4.32, 7.99], -1.10, -.15, 2.44)
}
