function buildLibrary({
  box,
  quad,
  book,
  finishGroup
}) {
  let seed = 15321

  function rnd() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const woods = [0xe0b17b, 0xd4a471, 0xd7ad7c]
  const linen = [0xe4cfab, 0x92745b, 0xab8760, 0x7d8673, 0x654333, 0x4c6071, 0x7a4443, 0xe9dabc]
  const prints = [
    [31, 39, 62, 249],
    [66, 32, 118, 249],
    [124, 23, 176, 249],
    [181, 37, 224, 249],
    [257, 48, 291, 249],
    [296, 11, 358, 249],
    [365, 46, 412, 249],
    [445, 43, 502, 249],
    [510, 27, 565, 249],
    [571, 26, 612, 249],
    [619, 20, 682, 249],
    [706, 28, 749, 249],
    [43, 278, 98, 503],
    [130, 289, 173, 503],
    [181, 279, 212, 503],
    [219, 288, 273, 503],
    [281, 308, 336, 503],
    [343, 296, 395, 503],
    [402, 295, 466, 503],
    [522, 292, 570, 503],
    [668, 285, 718, 503],
    [174, 537, 230, 777],
    [237, 539, 313, 777],
    [322, 556, 372, 777],
    [380, 541, 442, 777],
    [609, 539, 671, 777],
    [681, 556, 733, 777]
  ]

  function volume(x, y, z, w, h, lean, pattern) {
    const cloth = linen[Math.floor(rnd() * linen.length)]
    const depth = h * .64
    const front = (s, t) => [x, y + t * h, z + w * s + lean * t]
    const end = (s, t) => [x + depth, y + t * h, z + w * s + lean * t]
    const a = front(0, 0),
      b = front(1, 0),
      c = front(0, 1),
      d = front(1, 1)
    if (pattern) {
      const [u, v, r, bottom] = prints[Math.floor(rnd() * prints.length)]
      quad(d, c, a, b, cloth, 9, (r - u) / 1600, (bottom - v) / 1600, .5 + u / 1600, .5 + v / 1600)
    } else {
      quad(d, c, a, b, cloth, 28)
    }
    quad(a, c, end(0, 1), end(0, 0), cloth, 10)
    quad(b, d, end(1, 1), end(1, 0), cloth, 10)
    quad(c, d, end(1, 1), end(0, 1), 0xd3be9c, 12)
  }
  const first = -.24,
    span = 1.05
  box(3.553, .61, 3.96, .065, 1.21, 8.448, 0x634934, 23)
  for (let i = 0; i < 4; i++) box(3.32, i * .39, 3.96, .54, .037, 8.473, woods[i % 3], 1)
  for (let j = 0; j <= 8; j++) box(3.32, .585, first + j * span, .515, 1.17, .041, woods[j % 3], 23)
  box(3.303, 1.195, 3.96, .56, .018, 8.495, 0xe1b078, 1)
  finishGroup()
  for (let j = 0; j < 8; j++) {
    const start = first + j * span + .028
    for (let i = 0; i < 3; i++) {
      const y = .39 * i + .0185
      const stack = (j + 2 * i) % 5 === 0
      const stop = start + span - .055 - (stack ? .324 : .03 * rnd())
      let z = start
      while (z < stop - .035) {
        const w = Math.min(stop - z, .026 + .041 * rnd())
        const h = .231 + .111 * rnd()
        const lean = z + w + .073 > stop && z + w + .026 < stop ? .025 : 0
        volume(3.074 + .092 * rnd(), y, z, w, h, lean, rnd() < .42)
        z += w + .001 + lean
      }
      if (!stack) continue
      for (let n = 0; n < 3 + i; n++) {
        book(3.24, y + n * .031, start + .835, (n + j) % 4, PI * .5 + .09 * sin(n * 6.8), .031, .9)
      }
    }
    finishGroup()
  }
  for (const z of [1.73, 5.51])
    for (let i = 0; i < 4; i++) {
      book(3.29, 1.204 + i * .031, z, (i + 2) % 4, .18 * sin(i + z))
    }
  finishGroup()
  const clock = (angle, r, x) => [x, 2.54 + r * cos(angle), 1.69 - r * sin(angle)]
  for (let j = 0; j < 80; j++) {
    const a = j * TAU / 80,
      b = (j + 1) * TAU / 80
    const middle = clock(0, 0, 3.54)
    quad(middle, clock(a, .31, 3.54), clock(b, .31, 3.54), middle, 0xf5ecd5, 29)
    quad(clock(a, .331, 3.532), clock(b, .331, 3.532), clock(b, .331, 3.60), clock(a, .331, 3.60), 0x926735, 14)
    quad(clock(a, .307, 3.53), clock(b, .307, 3.53), clock(b, .331, 3.53), clock(a, .331, 3.53), 0xad834f, 14)
  }
  finishGroup()
}
