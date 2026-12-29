function buildReturn({
  quad,
  box,
  finishGroup
}) {
  const limestone = 0xe6d7bd,
    porcelain = 0xfff9ed,
    iron = 0x323331
  const facade = -3.825

  function stone(y, z, height, length, out = .1, tone = limestone) {
    box(facade - out * .5, y, z, out, height, length, tone, 25)
  }
  for (const [y, h, out] of [
      [-2.52, 6.4, .09],
      [.485, .12, .207],
      [.59, .094, .156],
      [.72, .173, .129],
      [6.97, 6.45, .09],
      [3.77, .091, .18],
      [3.865, .088, .235],
      [3.94, .04, .274]
    ]) {
    stone(y, 2.5, h, 27, out)
  }
  finishGroup()
  for (let i = -4; i <= 6; i++) {
    const z = 2.5 * i
    stone(2.283, z - 1.25, 2.92, .584, .1)
    stone(.196, z, .164, 2.414, .138, 0xdbccb5)
    stone(.087, z, .072, 2.472, .18)
    stone(-.027, z, .152, 2.291, .209, 0xf2e5cf)
    stone(-.128, z, .055, 2.33, .24)
    box(-3.944, -1.62, z, .068, 2.853, 1.796, 0x736d64, 22)
    box(-3.99, -1.62, z, .05, 2.85, .055, porcelain)
    for (const s of [-1, 1]) {
      stone(-1.61, z + s * .978, 2.925, .176, .196)
      stone(.527, z + s * .871, .355, .183, .22, 0xcdb999)
      box(-3.92, 1.299, z + s * 1.013, .32, .034, .034, iron, 22)
    }
    if (i < 0 || i > 3) {
      box(-3.775, 2.29, z, .078, 2.926, 1.94, 0x8097a0, 22)
      box(-3.836, 2.25, z, .051, 2.93, .061, porcelain)
      for (const y of [1.83, 2.77]) box(-3.841, y, z, .051, .056, 1.916, porcelain)
    }
    for (const s of [-1, 1]) {
      stone(2.302, z + s * 1.038, 2.922, .157, .157, 0xf2e5cf)
      stone(2.302, z + s * .965, 2.894, .026, .186, porcelain)
      stone(2.302, z + s * 1.114, 2.894, .039, .18)
      stone(3.606, z + s * 1.054, .211, .157, .214)
      stone(.953, z + s * 1.056, .205, .152, .19, 0xdac6a6)
    }
    stone(.824, z, .125, 2.288, .307, porcelain)
    stone(.749, z, .058, 2.207, .257)
    stone(3.677, z, .111, 2.263, .188, 0xf7edd9)
    stone(3.75, z, .055, 2.318, .223, porcelain)
    stone(3.768, z, .219, .248, .251)
    stone(3.637, z, .055, .186, .266)
    for (const y of [.941, 1.046, 1.298]) box(-4.071, y, z, .029, .022, 2.058, iron, 22)
    box(-4.071, 1.333, z, .054, .029, 2.111, iron, 22)
    for (let j = 0; j <= 10; j++) {
      const offset = z - 1.01 + j * .202
      box(-4.071, 1.104, offset, .017, .427, .017, iron, 22)
      if (i < 0 || i > 3 || j === 10) continue
      const loop = (t, r) => [-4.076, 1.176 + r * .111 * sin(t), offset + .101 + r * .085 * cos(t)]
      for (let k = 0; k < 14; k++) {
        const a = k * TAU / 14,
          b = (k + 1) * TAU / 14
        quad(loop(a, 1), loop(b, 1), loop(b, .897), loop(a, .897), iron, 22)
      }
    }
    finishGroup()
  }

  const {
    x,
    z,
    leaf,
    depth,
    top
  } = motion.spread
  const linen = 0x374b40
  const paper = 0xf8ebd3
  const half = depth * .5
  const edge = (u, h, v) => [x + u, h, z + v]
  for (const s of [-1, 1]) {
    const page = (u, v) => edge(s * u * leaf, top - .0155 * Math.exp(-u * 36) + .0045 * Math.exp(-u * 12), v * half)
    quad(edge(s * leaf, .800, half), edge(s * leaf, .800, -half), page(1, -1), page(1, 1), paper, 12)
    for (let i = 0; i < 48; i++) {
      const a = i / 48,
        b = (i + 1) / 48
      const material = s < 0 ? 24 : 26
      const du = s < 0 ? -.32 : 1
      const u0 = s < 0 ? .66 : 0
      quad(page(a, 1), page(b, 1), page(b, -1), page(a, -1), paper, material, du / 48, s < 0 ? .48 : 1, u0 + a * du, s < 0 ?
        .51 : 0)
      for (const end of [-1, 1]) {
        quad(edge(s * a * leaf, .802, half * end), edge(s * b * leaf, .802, half * end), page(b, end), page(a, end), paper,
          12)
      }
    }
  }
  finishGroup('paper')
  for (const s of [-1, 1]) {
    for (let j = 3; j >= 0; j--) {
      const w = leaf - .006 + j * .0013
      box(...edge(s * (w + .029) * .5, .8025 + j * .005, 0), w - .029, .005, depth - .004 + j * .001, j % 2 ? paper :
        0xe8dac0, 12)
    }
  }
  box(x, .7975, z, leaf * 2 + .018, .005, depth + .019, linen, 10)
  box(x, .806, z, .018, .015, depth + .002, linen, 10)
  const ribbon = (d, h, u) => edge(u - .012 - .24 * d, h, -half - d)
  quad(ribbon(-.092, .814, 0), ribbon(-.092, .814, .013), ribbon(.012, .814, .013), ribbon(.012, .814, 0), 0xa85134, 10)
  quad(ribbon(.012, .814, 0), ribbon(.012, .814, .013), ribbon(.036, .797, .013), ribbon(.036, .797, 0), 0x823820, 10)
  quad(ribbon(.036, .797, 0), ribbon(.036, .797, .013), ribbon(.1, .796, .013), ribbon(.095, .796, 0), 0xb55032, 10)
  finishGroup()
}
