function createDeskGeometry() {
  const { PI, sin, cos, sqrt, hypot, abs, sign, min, max } = Math
  const tau = PI * 2
  const vertices = [],
    indices = [],
    groups = []
  const ink = 0x29272b,
    silver = 0xdad7d5,
    cream = 0xfff0d7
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

  function tube(path, radius, rgb, m = 0, steps = 44, segments = 12) {
    grid(steps, segments, rgb, m, (u, v) => {
      const [x, y, z] = path(u)
      const p = path(u - .0001),
        q = path(u + .0001)
      const dx = q[0] - p[0],
        dy = q[1] - p[1],
        len = hypot(dx, dy)
      const n = [dy / len * cos(v * tau), -dx / len * cos(v * tau), sin(v * tau)]
      const r = radius(u)
      return [[x + n[0] * r, y + n[1] * r, z + n[2] * r], n]
    })
  }
  slab(0, -1.7, -13, 149, 3.4, 122, 2.4, .36, 0xf5dfc6, 1)
  end('desk')

  // The planter is on a stand behind the desk. Each blade has a folded midrib and a drooping tip.
  revolve([[0, -72], [8, -72], [8, -2], [12, -2], [12, 0], [0, 0]], 0xd9a474)
  revolve([[0, 0], [7.2, 0], [7.9, .45], [8.6, 1.9], [9.6, 14.7], [9.5, 15.2], [9.05, 15.4], [8.6, 15.1], [8.6, 14], [
    0, 13.9]], 0xfff1d8, 113)
  plate(0, 14.3, 0, 17.35, 17.35, 8.675, 0x48311f)

  function sprig(i) {
    const a = 2.4 * i,
      r = 5 + 9 * (.5 + .5 * sin(i * 7.31))
    const h = 14.2 + 14 + 18 * (.5 + .5 * cos(i * 3.13 + i * .43)) - r * .33
    const stem = t => [(2 + r * t * t) * cos(a), 14.18 + (h - 14.18) * t, (2 + r * t * t) * sin(a)]
    tube(stem, t => .135 - .07 * t, 0x69812a, 114, 10, 5)
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = stem(1 - k * .235)
      const angle = a + [.25, 1.43, -1.25][k]
      const dx = cos(angle),
        dz = sin(angle)
      const length = 10.4 + 3.6 * sin(i * 2.83 + k * 1.14) + k * .6
      const rise = 4 + 3 * sin(i * 3.45 + k * .88)
      const sag = 7.1 + 4 * cos(i * 5.7 + k)
      const roll = .83 * sin(i * 3.75 + k * 2.5)
      const c = [0x86a430, 0x638d2d, 0x3b6c23, 0x9dae25, 0x58801e][(i * 7 + k) % 5]
      grid(8, 10, c, 115, (u, v) => {
        const across = u * 2 - 1
        const reach = length * v
        const width = length * .39 * (sin(PI * v) ** .59) * (1.36 - .89 * v)
        const side = across * width
        const curl = side * roll - abs(side) * .22 + sin(PI * v) * .4
        const dy = (rise - 2 * sag * v) / length
        const slope = roll - sign(across) * .22
        return [[x + dx * reach - dz * side, y + rise * v - sag * v * v + curl, z + dz * reach + dx * side],
          [-dy * dx + slope * dz, 1, -dy * dz - slope * dx]]
      })
    }
  }
  for (let i = 0; i < 25; i++) sprig(i)
  end('plant')

  // Brushed aluminium shell, button cutout, trackpad, speakers, keys and hinge.
  slab(0, .15, .1, 31.8, .26, 20.7, 1.35, .1, 0x443c36)
  slab(0, .65, .1, 33.6, 1.14, 22.4, 1.24, .46, silver, 2)
  slab(0, .98, .12, 33.58, .5, 22.38, 1.23, .12, silver, 2)
  plate(0, 1.249, 6.17, 13.2, 8.17, .52, 0x736c67)
  plate(0, 1.263, 6.17, 13.07, 8.04, .46, 0xcac7c5, 2)
  slab(0, 1.22, -4.04, 28.4, .07, 10.72, .45, .03, 0x645e5b)
  for (const s of [-1, 1]) {
    plate(s * 15.3, 1.249, -4.04, 1.42, 10.47, .15, 0x898380, 9)
    for (const z of [-8.65, -7.12]) {
      slab(s * 16.79, .79, z, .04, .36, 1.02, .016, .009, ink)
      slab(s * 16.817, .79, z, .02, .08, .72, .008, 0, 0xa9a3a0)
    }
  }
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

  const H = DeskMotion.lidHeight
  slab(0, .09, H / 2, 33.58, .56, H, 1.2, .226, silver, 2)
  plate(0, -.196, H / 2, 33.16, H - .36, 1.02, 0x0d0e13, 3, true)
  plate(0, DeskMotion.glass, H * .51, ...DeskMotion.display, .55, 0x15151a, 4, true)
  plate(0, -.207, H - .464, .275, .275, .137, 0x303138, 2, true)
  plate(0, -.208, H - .464, .18, .18, .09, 0x111424, 0, true)
  plate(0, .378, H / 2, 6.5, 6.5, 3.24, 0xffffff, 5, false, 16)
  end('lid')

  // Sculpted wireless mouse. Transverse cross sections vary along the palm rest.
  const spow = (x, p) => sign(x) * abs(x) ** p

  function mousePoint(a, b) {
    const f = spow(sin(b), .8)
    const width = 3.36 * spow(cos(b), .8) * (1 - .095 * f)
    const crown = spow(cos(b), 1.05) * (1 + .31 * f)
    return [width * spow(cos(a), .83), .73 + .29 * crown + (sin(a) > 0 ? 2.36 * crown : -.9) * spow(abs(sin(a)), .8),
      5.58 * f]
  }
  grid(64, 58, 0xfffcf4, 6, (u, v) => {
    const a = tau * u,
      b = PI * (v - .5)
    const p = mousePoint(a, b),
      q = mousePoint(a + .0001, b),
      r = mousePoint(a, b + .0001)
    const qa = mousePoint(a - .0001, b),
      rb = mousePoint(a, b - .0001)
    const A = q.map((x, i) => x - qa[i]),
      B = r.map((x, i) => x - rb[i])
    const n = [A[2] * B[1] - A[1] * B[2], A[0] * B[2] - A[2] * B[0], A[1] * B[0] - A[0] * B[1]]
    const len = hypot(...n) || 1
    return [p, n.map(x => x / len), v, p[1]]
  })
  slab(0, .31, 0, 6.08, .61, 10.4, 2.95, .28, 0x817469, 2)
  end('mouse')

  const bindings = [0x674137, 0x35615b, 0x203e60]
  DeskMotion.bookSizes.forEach(([w, h, d], i) => {
    const cloth = bindings[i]
    const board = .22
    const radius = h / 2
    const spineZ = -d / 2 + .63
    const blockHeight = h - board * 2
    // Groups of folded sheets recede towards the middle of the fore-edge.
    const sections = 12
    for (let section = 0; section < sections; section++) {
      const v = (section + .5) / sections
      const thickness = blockHeight / sections
      const inset = .18 * Math.sin(v * PI) + .028 * Math.sin(section * 9)
      const shade = [0xfff3d9, 0xf5ebd6, 0xffefd0][section % 3]
      slab(0, board + v * blockHeight, .12 - inset * .5, w - .55, thickness, d - .91 - inset, .11, .015, shade, 7,
        3)
    }
    for (const y of [board / 2, h - board / 2]) {
      slab(0, y, .27, w, board, d - .54, .17, .082, cloth, 8)
    }
    // A convex case wraps around the text block. Raised bands catch the light as the book turns.
    const bands = [-.409, -.284, .284, .409]
    const relief = u => bands.reduce((z, x) => z + .065 * Math.exp(-(((u - .5 - x) * 98) ** 2)), 0)
    grid(128, 18, cloth, 116 + i, (u, v) => {
      const a = PI * v
      const r = .68 + relief(u)
      const tilt = (relief(u + .002) - relief(u - .002)) / (.004 * w)
      return [[(u - .5) * (w - .07), radius - radius * cos(a), spineZ - r * sin(a)],
        [-tilt, -cos(a) * r / radius, -sin(a)], u, 1 - v]
    })
    for (const side of [-1, 1]) {
      grid(1, 20, cloth, 8, (u, v) => {
        const a = PI * v
        return [[side * (w / 2 - .035), radius - radius * cos(a), spineZ - u * .68 * sin(a)], [side, 0, 0]]
      })
    }
    plate(0, h + .016, .27, w - .19, d - .73, .13, cloth, 108)
    if (i === 2) {
      grid(2, 15, 0x963c32, 119, (u, v) => {
        const s = Math.max(0, v - .26)
        const notch = v === 1 && u === .5 ? .38 : 0
        return [[w / 2 - .65 + 2.25 * v - notch, 1.42 - .9 * s * s, .96 * u + 2.3 - .64 * v], [.81 * s, 1, 0]]
      })
    }
    end('book' + i)
  })

  revolve([[0, 0], [5.36, 0], [5.49, .08], [5.49, .41], [5.38, .49], [0, .49]], 0xb57740, 109)
  revolve([[0, .5], [3.23, .5], [3.46, .57], [3.75, .83], [3.93, 1.14], [4.13, 1.8],
    [4.23, 2.55], [4.31, 7.88], [4.32, 8.8], [4.29, 8.97], [4.22, 9.05], [4.1, 9.05],
    [4.025, 8.98], [4.005, 8.82], [3.94, 3.4], [3.85, 1.8], [0, 1.8]], cream, 110)
  tube(u => [-3.97 - 3.04 * sin(PI * u) ** 1, 4.87 + 2.68 * cos(PI * u), 0],
    u => .535 + .19 * abs(2 * u - 1) ** 6, cream, 111, 52, 18)
  plate(0, 8.16, 0, 8.04, 8.04, 4.02, 0x9b4720, 112, false, 24)
  end('mug')
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), groups }
}
