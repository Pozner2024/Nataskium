const Botany = (() => {
  const { PI, sin, cos, hypot, min, max, floor } = Math
  const tau = 2 * PI
  const add = (a, b, d = 1) => [a[0] + b[0] * d, a[1] + b[1] * d, a[2] + b[2] * d]
  const unit = a => a.map(x => x / (hypot(...a) || 1))
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const turn = (x, y, angle) => add(x.map(v => v * cos(angle)), y, sin(angle))
  const up = [0, 1, 0]
  function basis(normal) {
    const axis = Math.abs(normal[1]) > .96 ? [1, 0, 0] : up
    const right = unit(cross(axis, normal))
    return [right, cross(normal, right)]
  }

  function spline(knots) {
    const last = knots.length - 1
    return t => {
      const p = min(.9999999, max(0, t)) * last
      const i = floor(p), s = p - i
      const a = knots[max(i - 1, 0)], b = knots[i], c = knots[i + 1], d = knots[min(last, i + 2)]
      return b.map((x, k) => {
        const m = (c[k] - a[k]) * .5, n = (d[k] - x) * .5
        return x + s * (m + s * (3 * (c[k] - x) - 2 * m - n + s * (2 * (x - c[k]) + m + n)))
      })
    }
  }

  function primitives(grid) {
    // Transport the cross-section with the tangent so a bent twig keeps the same thickness.
    function tube(path, radius, color, surface, steps = 12, sides = 6) {
      let x, y, p
      grid(sides, steps, color, surface, (u, t, i) => {
        if (i === 0) {
          p = path(t)
          const axis = unit(add(path(min(t + .001, 1)), path(max(t - .001, 0)), -1))
          if (!x) [x, y] = basis(axis)
          else {
            y = unit(cross(axis, x))
            x = cross(y, axis)
          }
        }
        const n = turn(x, y, tau * u)
        return [add(p, n, radius(t)), n, u, t]
      })
    }

    function oval(p, axis, w, h, color, surface, steps = 6) {
      const [x, y] = basis(axis)
      grid(steps, Math.ceil(steps * .67), color, surface, (u, v) => {
        const a = PI * (v - .5)
        const radial = turn(x, y, u * tau)
        return [add(add(p, radial, w * cos(a)), axis, h * sin(a)),
          unit(add(radial.map(q => q * cos(a) / w), axis, sin(a) / h))]
      })
    }
    return { tube, oval }
  }

  return { add, unit, cross, turn, up, basis, spline, primitives }
})()

function growTerraceFlowers(grid, end) {
  const { PI, cos, sin } = Math
  const { add, unit, cross, turn, up, basis, spline, primitives } = Botany
  const { tube, oval } = primitives(grid)
  const rose = 120, leaf = 121, wood = 122, bud = 123, filament = 124, pollen = 125
  const { flowerYaw, blossom } = Blossom
  const front = [sin(flowerYaw), 0, cos(flowerYaw)]
  let seed = 231
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const between = (lo, hi) => lo + (hi - lo) * random()
  const noise = () => between(-1, 1)

  // Each blade curves across its midrib and curls lengthwise around the flower centre.
  function blade(origin, across, along, normal, size, style, isLeaf = false) {
    const { tile, bend, twist, phase, tint } = style
    const shape = isLeaf ? leaf : rose
    const width = size * (isLeaf ? 1.17 : .97 + .08 * sin(phase))
    const steps = size > 3 && !isLeaf ? 14 : 7
    grid(steps, steps, tint, shape, (u, v) => {
      const x = u - .5
      const y = v - (isLeaf ? .018 : .061)
      const wave = 16 * x + phase + 1.85 * y
      const curl = isLeaf ? -.23 * y * y - .28 * Math.abs(x) : .113 * sin(PI * y) + bend * y * y + .81 * x * x
      const h = curl + twist * x * y + .036 * sin(wave) * y * y
      const dx = (isLeaf ? -.28 * Math.sign(x) : 1.62 * x) + twist * y + .576 * cos(wave) * y * y
      const dy = (isLeaf ? -.46 * y : .113 * PI * cos(PI * y) + 2 * bend * y) + twist * x +
        .072 * y * sin(wave) + .0666 * y * y * cos(wave)
      const p = add(add(add(origin, across, width * x), along, size * y), normal, size * h)
      const n = unit(add(add(normal, across, -dx * size / width), along, -dy))
      return [p, n, (tile + u) * .5, (Number(isLeaf) + 1 - v) * .5]
    })
  }
  const loose = { tile: 1, bend: .155, twist: .2, phase: 1.4, tint: 0xffcfda }
  blade([0, 0, 0], [1, 0, 0], [0, -1, 0], [0, 0, 1], 3.71, loose)
  end('petal')

  function twig(a, b, r, lift = .28) {
    tube(t => {
      const p = a.map((v, i) => v + (b[i] - v) * t)
      p[1] += lift * sin(PI * t)
      return p
    }, u => Math.max(.057, r * (1 - .38 * u)), 0x865039, wood, 5, 5)
  }

  function foliage(p, axis, size) {
    const across = unit(cross(axis, unit([noise() * .5, .76, .42 + noise() * .31])))
    const normal = cross(across, axis)
    const base = add(p, axis, .136 * size)
    twig(p, base, .077, .05)
    blade(base, across, axis, normal, size, { tile: random() > .52 ? 0 : 1,
      bend: 0, twist: noise() * .48, phase: noise() * PI, tint: 0xd1d2b0 }, true)
  }

  function calyx(p, n, size, closed) {
    const [right, vertical] = basis(n)
    const length = closed ? .31 : .205
    const radius = closed ? .179 : .139
    const throat = closed ? .03 : .145
    grid(20, 3, 0x8e5144, bud, (u, v) => {
      const spoke = turn(right, vertical, u * 2 * PI)
      const lobe = Math.max(0, cos(u * 10 * PI))
      const reach = radius * Math.sqrt(v) + .114 * lobe * v * v
      const depth = -length + v * (length + throat * lobe)
      const position = add(add(p, n, size * depth), spoke, size * reach)
      return [position, unit(add(spoke, n, v - 1))]
    })
  }

  function closedBud(p, n, size, color) {
    const [right, vertical] = basis(n)
    calyx(p, n, size, true)
    grid(16, 8, color, bud, (u, v) => {
      const side = turn(right, vertical, 2 * PI * u + .55 * v)
      const a = PI * (v - .5)
      const fold = .96 + .049 * sin(10 * PI * u)
      const r = .214 * fold * cos(a) * (1.25 - .56 * v)
      const position = add(add(p, n, .34 * size * sin(a)), side, r * size)
      return [position, unit(add(side.map(x => x * cos(a)), n, .68 * sin(a)))]
    })
  }

  function flower(p, n, size, hero = false) {
    const [right, vertical] = basis(n)
    const rotation = hero ? 0 : PI * noise()
    const saturated = random() < .23
    const tint = saturated ? 0xffb5c6 : [0xffc6cf, 0xffeef3, 0xffd5ec][Math.floor(random() * 3)]
    const opening = hero ? 0 : Blossom.ease(sin(p[0] * 4.7 - p[2] * 9.5), .15, .99)
    calyx(p, n, size, false)
    for (let j = hero ? 1 : 0; j < 5; j++) {
      const theta = rotation + j * 2 * PI / 5 + noise() * .134
      const ray = turn(right, vertical, theta - PI / 2)
      const angle = opening * 1.03 + .096 * cos(theta * 3.2)
      const along = turn(ray, n, angle)
      const normal = turn(n, ray, -angle)
      const length = size * between(.81, 1.087) * (1 - .16 * opening)
      blade(p, turn(right, vertical, theta), along, normal, length, {
        tile: saturated || random() < .18 ? 1 : 0,
        bend: between(-.17, .51) + .068 * opening, twist: between(-.31, .49), phase: PI * noise(), tint,
      })
    }
    oval(add(p, n, .058 * size), n, .076 * size, .051 * size, 0xab3734, pollen, 10)
    if (hero) {
      for (let j = 0; j < 11; j++) {
        const axis = turn(right, vertical, j * 2.4)
        const tip = add(add(p, n, size * (.148 + .05 * sin(j))), axis, size * .056)
        const neck = t => add(p, add(tip, p, -1), t)
        tube(neck, () => .017, 0xffc690, filament, 2, 4)
        oval(tip, axis, .042, .074, 0xe7a128, pollen)
      }
    }
    const count = hero ? 25 : size > 2.6 ? 14 : 8
    for (let j = 0; j < count; j++) {
      const axis = turn(right, vertical, j * 2.4 + .25 * sin(j))
      const h = size * between(.149, .327), spread = size * between(.095, .295) * (1 - .61 * opening)
      const path = t => add(add(p, n, .051 * size + t * h), axis, .017 * size + spread * t * (1.42 - .42 * t))
      tube(path, t => (.0066 - .0025 * t) * size, 0xffd1b3, filament, 3, 4)
      oval(path(1), unit(add(n, axis, 1.8)), .012 * size, .024 * size, j % 3 ? 0xf3b24d : 0xc36d28, pollen, 5)
    }
  }

  function spray(p, count, size) {
    const phase = random() * PI * 2
    for (let j = 0; j < count; j++) {
      const angle = j * 2.4 + phase
      const axis = unit([sin(angle), between(-1.3, .92), cos(angle)])
      const tip = add(p, axis, size * between(.84, 1.49))
      const face = unit(add(axis, front, between(.15, 1.1)))
      twig(p, tip, .049 * size)
      if (random() < .33) {
        closedBud(tip, face, size, random() < .6 ? 0xd33862 : 0xff83a4)
      } else {
        flower(tip, face, size * between(.68, 1.13))
      }
    }
    for (let j = 0; j < 2; j++) {
      const a = phase + 3.14 * j + .83
      foliage(p, unit([sin(a), noise() * .65, cos(a)]), size * between(1.05, 2.05))
    }
  }

  // Branch anchors are expressed across the terrace, above the table and towards the viewer.
  const xyz = ([x, y, z]) => [.6 * x - .8 * z, y, .8 * x + .6 * z]
  function limb(points, width, clusters = []) {
    const path = spline(points.map(xyz))
    const taper = t => Math.max(.063, width * (1 - .89 * t)) * (1 + .084 * sin(54 * t) + .048 * sin(89 * t))
    tube(path, taper, 0x614033, wood, points.length * 7, 9)
    for (const [t, count, size] of clusters) spray(path(t), count, size)
    return path
  }
  const crown = limb([[59, 27, -10], [37, 45, -10], [25, 59, -8], [11, 72, -4],
    [-9, 87, -7], [-22, 78, -9], [-33, 65, -4], [-46, 58, 3]], 1.04,
  [[.37, 3, 3.6], [.52, 4, 3.1], [.64, 4, 3.7], [.79, 3, 2.8], [.92, 3, 2.7]])
  function offshoot(parent, t, points, width, clusters) {
    const [x, y, z] = parent(t)
    return limb([[.6 * x + .8 * z, y, -.8 * x + .6 * z], ...points], width, clusters)
  }
  const hero = offshoot(crown, .433, [[5, 70, -5], [-2, 67, -3], [-7.2, 62, -.4]], .44,
    [[.32, 3, 2.65], [.69, 2, 2.33]])
  flower(blossom, front, 3.85, true)
  offshoot(hero, .58, [[-7, 66, -2], [-13, 64, -1], [-16, 60, -2]], .18,
    [[.68, 2, 2.25], [1, 1, 2.9]])
  offshoot(crown, .32, [[14, 62, -6], [9, 54, -5], [5, 53, -6], [.2, 45, -2]], .245,
    [[.28, 2, 3.25], [.69, 3, 2.9], [1, 3, 2.4]])
  offshoot(crown, .76, [[-30, 65, -7], [-32, 54, -7], [-42, 48, -9]], .28,
    [[.42, 3, 3.3], [.82, 4, 2.6]])
  offshoot(crown, .22, [[36, 57, 8], [33, 72, 10], [14, 86, 20], [-8, 92, 22]], .49,
    [[.18, 3, 3.5], [.43, 4, 3.8], [.77, 3, 3.1]])
  // Three cut sprays share the narrow neck of the vase at (15, 0, 22).
  const stems = limb([[26.6, 10, 1.2], [27.2, 17, 1.1], [29.3, 30, .1], [27, 38, 0], [31, 47, -1]],
    .32, [[.5, 3, 2], [.79, 3, 2.8], [1, 3, 2]])
  offshoot(stems, .38, [[24.5, 26, 0], [22.7, 32, -1], [18.8, 35, -1]], .23,
    [[.42, 2, 2.15], [.79, 3, 2.55], [1, 2, 2]])
  limb([[26.4, 10.1, 1.7], [26, 15, 1.4], [23.9, 20, 1], [21, 22, 2.9]], .22,
    [[.65, 2, 2.36], [1, 2, 1.94]])
  limb([[27.2, 10.1, 1], [28, 14, .8], [33, 19, .3], [36, 28, -.8]], .26,
    [[.62, 3, 1.8], [.98, 3, 2.25]])
  // Secondary wood carries younger twigs, unopened buds and small rosettes at the nodes.
  const upper = offshoot(crown, .275, [[21, 64, -7], [5, 77, -9], [-9, 78, -6], [-19, 76, -6],
    [-24, 70, -5], [-30, 66, -4]], .49, [[.18, 3, 2.1], [.54, 2, 2], [.69, 4, 2.4], [1, 3, 2.12]])
  const fork = offshoot(crown, .29, [[18, 60, -8], [11, 60.5, -9], [6, 57, -8], [1, 56, -6]],
    .195, [[.22, 3, 2.7], [.8, 2, 2], [1, 2, 2.45]])
  offshoot(fork, .72, [[6, 54, -8], [6.8, 51, -7], [5.4, 47.8, -6], [2.4, 46, -4]], .119, [[.49, 2, 1.72]])
  const side = offshoot(stems, .37, [[31, 26, 2], [32, 34, 3], [30, 39, 4]], .164,
    [[.56, 4, 2.05], [.88, 3, 2.6], [1, 3, 2.1]])
  offshoot(side, .45, [[25, 32, 3], [24.6, 37, 5], [19.9, 38, 6]], .177,
    [[.44, 3, 2.05], [.78, 4, 1.9]])
  offshoot(hero, .23, [[5, 68, -2], [8, 66, -1]], .136, [[.7, 2, 1.78]])
  for (const [path, nodes] of [[crown, 19], [upper, 11], [fork, 4], [stems, 6], [side, 4], [hero, 3]]) {
    for (let i = 0; i < nodes; i++) {
      const t = between(.16, .95)
      const p = path(t)
      const k = [noise(), noise(), noise()]
      const tip = add(p, k, between(1.4, 4.1))
      twig(p, tip, between(.067, .13), .33 * noise())
      const axis = unit(k)
      oval(tip, axis, .185, .36, 0x75502f, bud)
      if (random() < .83) foliage(tip, unit(add(k, up, .18)), between(1.36, 3.56))
      if (random() < .65) foliage(tip, unit([noise(), noise(), noise()]), between(1.45, 3.15))
    }
  }
  const hanging = offshoot(fork, .38, [[10, 58, -8], [5, 53, -8], [-1, 52.3, -6], [-5, 53, -5]], .143,
    [[.16, 3, 2.3], [.94, 2, 1.86]])
  for (const [t, length, direction] of [[.46, 3.35, -1], [.62, 2.4, 1], [.82, 3.6, -1]]) {
    const base = hanging(t)
    const n = unit([.24 * direction, -.9, .29 * direction])
    const tip = add(base, n, length)
    twig(base, tip, .088, .24)
    closedBud(tip, n, 2.62, direction > 0 ? 0xcb2354 : 0xf67699)
  }
  offshoot(stems, .25, [[28.7, 23, -2.6], [28.8, 30, -4.2], [25.5, 36, -4.5]], .156,
    [[.36, 3, 2.12], [.65, 3, 2.37], [1, 3, 2.21]])
  offshoot(crown, .68, [[-19, 77, 1], [-26, 73, 4], [-29, 66, 4]], .22,
    [[.19, 3, 2.11], [.65, 3, 2.74], [1, 2, 2.4]])
  const openingSprig = offshoot(upper, .39, [[3.5, 74.4, -7.3], [2.4, 71.8, -6.6], [-.36, 70.7, -5.8],
    [-2.3, 70.3, -6.4], [-4.6, 71.1, -6]], .186, [[.32, 3, 2.3], [.92, 3, 2.36]])
  const knot = openingSprig(.6)
  const earlyFlower = xyz([.35, 68.15, -5.08])
  twig(knot, earlyFlower, .108, .22)
  flower(earlyFlower, unit([-.28, -.41, .87]), 2.88)
  foliage(knot, unit([-.18, .8, -.51]), 3.38)
  offshoot(crown, .33, [[23.4, 60.7, -3.1], [29.3, 56.4, -1.6], [36, 51, .92]], .218,
    [[.15, 3, 2.75], [.48, 3, 2.67], [.77, 3, 2.6]])
  // Young leaf fans stay clustered around the joints of older wood.
  function leafFan(path, fraction, length) {
    const base = path(fraction)
    const tip = add(base, unit([noise(), noise(), noise()]), length)
    twig(base, tip, .118, .45 * noise())
    for (let i = 0; i < 4; i++) {
      const t = i * 2.4
      foliage(tip, unit([cos(t), noise() * 1.6, sin(t)]), between(.74, 2.28))
    }
    const axis = unit(add(tip, base, -1))
    closedBud(add(tip, axis, .24), axis, .96, 0xad3f54)
  }
  for (const t of [.235, .282, .306, .398, .54, .64, .689, .743]) leafFan(crown, t, between(1.13, 3.66))
  for (const t of [.142, .287, .39, .648, .88]) leafFan(stems, t, between(1.08, 2.57))
  leafFan(hanging, .34, 1.35)
  leafFan(openingSprig, .84, 1.82)
  end('branches')
}
