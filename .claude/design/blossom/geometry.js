function createBlossomGeometry() {
  const { PI, sin, cos, hypot, abs, sign, min, max } = Math
  const tau = PI * 2
  const vertices = [],
    indices = [],
    groups = []
  const ink = 0x29272b,
    silver = 0xc3c2c1,
    cream = 0xfff9f0
  const color = rgb => [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255]
  const end = name => {
    const start = groups.at(-1)?.end ?? 0
    groups.push({ name, start, end: indices.length })
  }

  function vertex(p, n, c, m, u, v) {
    vertices.push(...p, ...n, ...c, m, u, v)
  }

  function grid(nu, nv, rgb, m, sample) {
    const start = vertices.length / 12
    const c = color(rgb)
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv
        const [p, n, a = u, b = v] = sample(u, v, i, j)
        vertex(p, n, c, m, a, b)
        if (!i || !j) continue
        const k = start + j * (nu + 1) + i
        indices.push(k - nu - 2, k - 1, k, k - nu - 2, k, k - nu - 1)
      }
  }

  function plate(x, y, z, w, d, r, rgb, m = 0, flip = false, steps = 8) {
    const c = color(rgb),
      first = vertices.length / 12
    const n = [0, flip ? -1 : 1, 0]
    vertex([x, y, z], n, c, m, .5, .5)
    for (let i = 0; i <= 4 * steps; i++) {
      const q = Math.floor(i / steps) % 4
      const a = (q + (i % steps) / (steps - 1)) * PI / 2
      const dx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r) + cos(a) * r
      const dz = (q < 2 ? 1 : -1) * (d / 2 - r) + sin(a) * r
      vertex([x + dx, y, z + dz], n, c, m, .5 + dx / w, .5 + (flip ? -dz : dz) / d)
      if (i) indices.push(first, first + i, first + i + 1)
    }
  }
  // Bevels share the same perimeter as the two flat caps, so the rim catches the window light.
  function slab(x, y, z, w, h, d, r, b, rgb, m = 0, steps = 7) {
    b = min(r * .98, h * .49, b)
    const rings = b > 0 ? [-PI / 2, -PI / 3, -PI / 6, 0, 0, PI / 6, PI / 3, PI / 2] : [0, 0]
    grid(4 * steps, rings.length - 1, rgb, m, (u, v, i, j) => {
      const q = Math.floor(i / steps) % 4
      const a = (q + (i % steps) / (steps - 1)) * PI / 2,
        phi = rings[j]
      const R = r - b + b * cos(phi)
      const dx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r) + cos(a) * R
      const dz = (q < 2 ? 1 : -1) * (d / 2 - r) + sin(a) * R
      return [[x + dx, y + (v < .5 ? -1 : 1) * (h / 2 - b) + b * sin(phi), z + dz],
        [cos(a) * cos(phi), sin(phi), sin(a) * cos(phi)], dx / w + .5, 1 - v]
    })
    for (const s of [-1, 1]) plate(x, y + s * h / 2, z, w - 2 * b, d - 2 * b, r - b, rgb, m, s < 0, steps)
  }

  function revolve(profile, rgb, m = 0, count = 80) {
    grid(count, profile.length - 1, rgb, m, (u, v, i, j) => {
      const [r, y] = profile[j], lo = profile[max(0, j - 1)], hi = profile[min(profile.length - 1, j + 1)]
      const a = tau * (u - .5),
        nx = hi[1] - lo[1],
        ny = lo[0] - hi[0],
        len = hypot(nx, ny) || 1
      return [[r * sin(a), y, -r * cos(a)], [nx * sin(a) / len, ny / len, -nx * cos(a) / len], u, y]
    })
  }


  const { tube, oval } = Botany.primitives(grid)
  slab(0, -40, 0, 285, 70, 44, .9, .8, 0xfff7f0, 130)
  end('parapet')
  slab(61, 34, -92, 43, 220, 44, .9, .72, 0xfff6ee, 130)
  slab(0, -79, -15, 280, 8, 152, .9, .73, 0xe9e0db, 130)
  end('terrace')

  revolve([[0, -75], [23, -75], [22.9, -74], [21, -73], [13, -71], [8, -66], [5.4, -59],
    [4.1, -48], [3.8, -24], [4.9, -16], [6.9, -10], [10, -6.3], [16, -3.2], [18, -2.35]],
    0xf6f1e9, 134, 100)
  revolve([[0, -2.35], [43.1, -2.35], [44.32, -2.26], [44.75, -1.94], [44.98, -1.48],
    [45, -.84], [44.86, -.4], [44.52, -.1], [44.02, 0], [43.77, 0], [0, 0]], 0xfffcf8, 1, 180)
  end('desk')

  revolve([[0, 0], [2.77, 0], [3.18, .16], [3.65, 1.22], [4.24, 3.8], [4.35, 5.2],
    [4.14, 7.3], [3.55, 9.2], [2.23, 11.6], [1.93, 12.52], [1.88, 12.99], [1.76, 13.06],
    [1.57, 12.95], [1.55, 12.55], [1.77, 11.6], [2.7, 8.6], [0, 8]], 0xf6c8c0, 113, 96)
  end('vase')
  growTerraceFlowers(grid, end)

  // Brushed aluminium shell, button cutout, trackpad, speakers, keys and hinge.
  slab(0, .15, .1, 31.8, .26, 20.7, 1.35, .1, 0x443c36)
  slab(0, .65, .1, 33.6, 1.14, 22.4, 1.24, .46, silver, 2)
  slab(0, .98, .12, 33.58, .5, 22.38, 1.23, .12, silver, 2)
  plate(0, 1.249, 6.17, 13.24, 8.21, .53, 0x625e61)
  plate(0, 1.263, 6.17, 13.07, 8.04, .46, 0xb9b8b8, 2)
  slab(0, 1.22, -4.04, 28.4, .07, 10.72, .45, .03, 0x645e5b)
  for (const s of [-1, 1]) {
    plate(s * 15.3, 1.249, -4.04, 1.42, 10.47, .15, 0x898380, 9)
    for (const z of [-8.65, -7.12]) {
      slab(s * 16.79, .79, z, .04, .36, 1.02, .016, .009, ink)
      slab(s * 16.817, .79, z, .02, .08, .72, .008, 0, 0xa9a3a0)
    }
  }
  slab(0, 1.087, 11.298, 6.68, .198, .056, .027, .019, 0x766f6f, 2)
  slab(0, 1.26, -10.25, 28.5, .4, .86, .27, .12, ink)
  for (const x of [-14.45, 14.45]) slab(x, 1.25, -10.24, 2.85, .56, .94, .33, .23, silver, 2)
  const rows = [
    [1.32, ...Array(12).fill(1), 1.3],
    [...Array(13).fill(1), 1.65],
    [1.44, ...Array(12).fill(1), 1.21],
    [1.69, ...Array(11).fill(1), 1.96],
    [2.13, ...Array(10).fill(1), 2.52],
    [1, 1, 1, 1.25, 5.15, 1.25, 1, 1, 1, 1]
  ]
  rows.forEach((row, j) => {
    let x = -13.92
    const pitch = 27.84 / row.reduce((a, b) => a + b)
    row.forEach((size, i) => {
      const w = size * pitch - .16,
        z = j === 0 ? -8.66 : -7.16 + 1.84 * (j - 1),
        d = j === 0 ? .97 : 1.67
      slab(x + w / 2 + .08, 1.346, z, w, .18, d, .235, .073, 0x26242a, 0, 4)
      plate(x + w / 2 + .08, 1.441, z, w - .19, d - .17, .13, 0x28272b, 10 + j * 16 + i, false, 4)
      x += size * pitch
    })
  })
  end('base')

  const H = Blossom.lidHeight
  slab(0, .09, H / 2, 33.58, .56, H, 1.2, .226, silver, 2)
  plate(0, -.196, H / 2, 33.16, H - .36, 1.02, 0x0d0e13, 3, true)
  plate(0, Blossom.glass, H * .51, ...Blossom.display, .55, 0x15151a, 4, true)
  plate(0, -.207, H - .464, .275, .275, .137, 0x303138, 2, true)
  plate(0, -.208, H - .464, .18, .18, .09, 0x111424, 0, true)
  end('lid')

  function boundBook(name, w, h, d, cloth) {
    const board = .16
    for (const y of [board / 2, h - board / 2]) {
      slab(0, y, 0, w, board, d, .41, .072, cloth, 8)
    }
    const sections = 9
    for (let i = 0; i < sections; i++) {
      const t = (i + .5) / sections
      const thickness = (h - 2 * board) / sections
      const inset = .1 * sin(PI * t) + .032 * sin(i * 5)
      slab(-.09, board + (i + .5) * thickness, 0, w - .44 - inset, thickness, d - .54,
        .21, .018, i % 2 ? 0xf5ebd9 : 0xfff4e3, 7, 4)
    }
    slab(.33 - w / 2, h / 2, 0, .74, h, d - .026, .35, .29, cloth, 8)
    for (const inset of [.52, .59]) {
      slab(inset - w / 2, h + .006, 0, .034, .012, d - .18, .016, .004, 0x614335, 8)
    }
    // The woven ribbon bends around the page block before its tip meets the table.
    const ribbon = name === 'journal' ? 0x8d2940 : 0x75442d
    grid(6, 18, ribbon, 6, (u, t) => {
      const curve = t * t * (3 - 2 * t)
      const x = 1.8 + (u - .5) * .68 - 1.24 * curve
      const y = .055 + .48 * h * (1 - curve) + .043 * sin(PI * u)
      const z = d / 2 - .34 + 2.03 * t + .17 * abs(2 * u - 1) * t
      return [[x, y, z], [.13 * cos(PI * u), 1, .34 * sin(PI * t)]]
    })
    end(name)
  }
  boundBook('book', 14.7, 1.96, 19.1, 0x966d50)
  boundBook('journal', 17.4, 1.32, 12.35, 0x3c3536)

  // White glazed cup, loop handle and an inset espresso surface.
  revolve([[0, .096], [2.44, .096], [2.61, 0], [2.84, 0], [2.91, .095], [2.96, .22],
    [3.23, .42], [3.46, .92], [3.7, 1.7], [4.1, 4.68], [4.23, 7.72], [4.23, 8.19], [4.216, 8.274],
    [4.155, 8.341], [4.09, 8.372], [4.031, 8.367], [3.972, 8.323], [3.936, 8.238],
    [3.91, 7.85], [3.75, 4.71], [3.26, 1.89], [0, 1.43]], cream, 110, 96)
  tube(u => [3.9 + 3.03 * sin(PI * u) - .24 * u, 4.42 + 2.45 * cos(PI * u), 0],
    u => .407 + .257 * abs(2 * u - 1) ** 5, cream, 111, 44, 16)
  for (const [x, y] of [[4.13, 6.86], [3.68, 1.97]]) {
    oval([x, y, 0], [1, 0, 0], .625, .49, cream, 111, 16)
  }
  plate(0, 7.19, 0, 7.82, 7.82, 3.91, 0x7d3617, 112, false, 24)
  end('mug')

  function penSection(a, b, r0, r1, rgb, kind = 131) {
    tube(t => [a + (b - a) * t, .54, 0], t => r0 + (r1 - r0) * t, rgb, kind, 2, 24)
  }
  const gold = 0xe9bc85
  penSection(-7.23, -6.86, .032, .104, 0x473238)
  penSection(-6.86, -6.74, .11, .143, gold)
  penSection(-6.86, -5.95, .104, .444, gold)
  penSection(-5.95, 1.9, .444, .514, 0x74042f)
  penSection(-5.96, -5.84, .454, .454, gold)
  penSection(1.64, 1.71, .522, .522, gold)
  penSection(1.9, 2.09, .527, .535, gold)
  penSection(2.09, 6.46, .536, .52, 0x720c3a)
  penSection(6.46, 6.85, .527, .32, gold)
  oval([6.85, .54, 0], [1, 0, 0], .32, .14, gold, 131)
  penSection(6.23, 6.31, .534, .534, gold)
  tube(t => [6.48 - t * 3.62, 1.04 + .14 * sin(PI * t), .19], t => .105 - .036 * t, gold, 131, 16, 8)
  oval([2.92, 1.04, .19], [1, 0, 0], .111, .178, gold, 131, 9)
  end('pen')

  const tortoise = 0x481e19
  function lensPoint(s, a) {
    return [s * (3.72 + 2.88 * cos(a)), 1.226 - 1.054 * sin(a), 2.43 * sin(a) - .12 * cos(2 * a)]
  }
  for (const s of [-1, 1]) {
    tube(t => lensPoint(s, tau * t), t => .101 + .048 * max(0, -sin(tau * t)), tortoise, 132, 64, 8)
    slab(6.73 * s, 1.218, -.074, .74, .34, .481, .13, .075, tortoise, 132)
    slab(6.84 * s, 1.223, -.064, .22, .358, .504, .089, .035, gold, 131)
    oval([s * 6.62, 1.402, -.063], [0, 1, 0], .088, .034, gold, 131)
    const temple = Botany.spline([[6.73 * s, 1.16, 0], [6.62 * s, .56, .11], [5.9 * s, .22, .28],
      [-3.6 * s, .18, s * .69], [-6.4 * s, .18, s * 1.55], [-7 * s, .16, s * 1.67]])
    tube(temple, t => .098 + .077 * Blossom.ease(t, .5, .76), tortoise, 132, 36, 8)
    tube(t => temple(.21 + .156 * t), () => .105, gold, 131, 9, 8)
    oval([s * 1.01, .851, .64], [0, -.4, 1], .164, .433, 0xd8b38f, 131)
  }
  tube(t => [(t - .5) * 1.88, 1.376 + .245 * sin(PI * t), -.424 - .56 * sin(PI * t)],
    () => .09, 0x97683c, 131, 20, 8)
  end('glasses')
  for (const s of [-1, 1]) {
    grid(64, 4, 0xd4e8fb, 133, (u, v) => {
      const point = lensPoint(s, tau * u)
      const p = [s * 3.72 + v * (point[0] - s * 3.72), 1.226 + v * (point[1] - 1.226) + .17 * (1 - v * v), v * point[2]]
      return [p, [.147 * s * v * cos(tau * u), 1, .432 + .176 * v * sin(tau * u)]]
    })
  }
  end('lenses')
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), groups }
}
