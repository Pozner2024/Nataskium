const Blossom = (() => {
  const { sin, cos, PI, min, max } = Math
  const rad = PI / 180
  const clamp = x => min(1, max(0, x))
  const mix = (a, b, t) => a + (b - a) * t
  function ease(t, a, b) {
    const u = clamp((t - a) / (b - a))
    return u * u * (3 - 2 * u)
  }

  const duration = 13.4
  const display = [32.14, 19.69]
  const hinge = -10.3, axle = 1.71, glass = -.205, lidHeight = 21.3
  const open = 102 * rad, finalDistance = 15.3
  const screenY = axle + lidHeight * .51 * sin(open) + glass * cos(open)
  const screenZ = hinge + lidHeight * .51 * cos(open) - glass * sin(open)
  const blossom = [-4, 62, -6]
  const flowerYaw = -43 * rad
  const root = [0, 0, 0, 0]
  // Positions and offsets are in centimetres. Each approach starts outside the portrait frame.
  const paths = {
    base:    { at: [0, 0, 0], offset: [-27, -60], turn: -.065, start: 3.63, stop: 4.93 },
    book:    { at: [25.8, 2.1, -.12], offset: [28, 17], turn: .14, start: 4.86, stop: 5.79 },
    journal: { at: [-17.15, 22.53, -.49], offset: [-29, -30], turn: .11, start: 6.05, stop: 7.07 },
    glasses: { at: [.65, 25.76, -1.72], offset: [8, 24], turn: -.18, start: 6.89, stop: 7.79 },
  }
  const cupDown = 6.43

  function placeItems(t, petal) {
    const items = {
      terrace: [0, 0, 0, -53.13 * rad], parapet: [39.2, 0, -29.4, -10 * rad], desk: root,
      vase: [15, 0, 22, 0], branches: root, petal: petal.position,
    }
    const visible = {}
    for (const [name, path] of Object.entries(paths)) {
      const [x, z, yaw] = path.at
      const [dx, dz] = path.offset
      const distance = 1 - ease(t, path.start, path.stop)
      const turn = path.turn * (1 - ease(t, path.start + .11, path.stop))
      items[name] = [x + distance * dx, 0, z + distance * dz, yaw + turn]
      visible[name] = t >= path.start
    }
    items.lid = items.base
    visible.lid = visible.base
    const lid = open * ease(t, 4.81, 5.76) + .029 * sin(PI * ease(t, 5.36, 5.94))

    // Slow the cup before contact. The liquid continues moving after the ceramic has stopped.
    const lowering = 1 - ease(t, 5.17, cupDown)
    const [bookX, bookZ] = paths.book.at
    const approach = ease(t, 5.915, 6.14)
    items.mug = [bookX + lowering * 22, 1.96 + 117 * lowering, bookZ - (9 + 21 * approach) * lowering, -.66 + .14 * lowering]
    visible.mug = t >= 5.17

    // Follow the front edge of the tabletop to clear the petal and the laptop's near corner.
    const notebook = paths.journal
    const arc = sin(PI * ease(t, notebook.start, notebook.stop))
    items.journal[0] -= 2.75 * arc
    items.journal[2] += 1.48 * arc
    const [x, , z, yaw] = items.journal
    const penYaw = yaw - .22
    const coast = 1 - ease(t, 6.66, 7.29)
    const rebound = .13 * sin(PI * clamp((t - 7.29) / .32))
    const roll = 2.42 * coast - rebound
    const penPitch = -roll / .535
    const clip = max(0, -.62 * cos(penPitch) - .19 * sin(penPitch) - .46)
    items.pen = [x + roll * sin(penYaw), 1.32 + clip, z + roll * cos(penYaw), penYaw]
    visible.pen = visible.journal
    return { items, visible, lid, penPitch }
  }

  function fallingPetal(t) {
    const u = clamp((t - 1.38) / 2.34)
    const drop = u * u * (1.84 - .84 * u)
    const sway = sin(PI * u)
    const land = ease(t, 3.46, 3.75)
    const bounce = .43 * sin(PI * clamp((t - 3.72) / .22))
    const [x, y, z] = blossom
    return {
      position: [
        mix(x, -26.4, drop) + sway * (6 * sin(10 * u) - 5),
        mix(y, .048, drop) + sway * .88 * sin(17 * u) + bounce,
        mix(z, -4.27, drop) + sway * (6.7 + 4.5 * sin(8 * u)),
        flowerYaw + 7.6 * ease(u, 0, 1),
      ],
      pitch: mix(.58 * sin(u * 18) + .4 * u, PI / 2, land) + .22 * bounce,
      tilt: (1 - land) * (.93 * sin(12 * u) - .36 * sin(19 * u)),
    }
  }

  function frame(t, aspect) {
    const petal = fallingPetal(t)
    const objects = placeItems(t, petal)
    const glide = ease(t, -.45, 1.48)
    const widen = ease(t, 1.44, 3.97)
    const follow = ease(t, 1.48, 2.48) * (1 - ease(t, 2.55, 3.9))
    const focusPetal = ease(t, 1.39, 1.84) * (1 - ease(t, 3.06, 3.97))
    const drift = ease(t, 3.72, 8.44)
    const settle = ease(t, 6.64, 8.54)
    const orbit = ease(t, 8.36, 11.36)
    const entry = ease(t, 10.02, 12.74)
    const yaw = mix(-33 - 12 * glide, -56 + 5.4 * drift, widen) * (1 - orbit) * rad
    const elevation = mix(-3 + 6 * glide, 19.4 + 1.7 * drift - 5.3 * settle, widen)
    const pitch = (mix(elevation, 12, orbit) + 5 * sin(PI * orbit)) * rad
    const focus = [
      mix(5.65 - 9.65 * glide, 0, widen) + .45 * follow * (petal.position[0] - blossom[0]),
      mix(mix(69.25 - 8.05 * glide, 18.6 - .7 * drift + 6.8 * settle, widen), screenY, orbit),
      mix(mix(-2 - 4 * glide, 2.2, widen), screenZ, orbit),
    ]
    const wideDistance = 94 - 4 * drift + 25 * settle - 26 * orbit
    const dist = mix(mix(25.5 - 4.4 * glide, wideDistance, widen), finalDistance, entry)
    const forward = [-sin(yaw) * cos(pitch), -sin(pitch), -cos(yaw) * cos(pitch)]
    const right = [cos(yaw), 0, -sin(yaw)]
    const up = [-sin(yaw) * sin(pitch), cos(pitch), -cos(yaw) * sin(pitch)]
    const eye = focus.map((v, i) => v - dist * forward[i])
    const focusDistance = dist + focusPetal * petal.position.slice(0, 3)
      .reduce((sum, v, i) => sum + (v - focus[i]) * forward[i], 0)
    return {
      t, ...objects, petalTilt: petal.tilt, aspect, eye, forward, right, up, focusDistance,
      lens: .515, petalPitch: petal.pitch,
      power: ease(t, 10.31, 11.96), question: ease(t, 12.68, 13.33),
    }
  }
  return { frame, duration, cupDown, display, hinge, axle, glass, lidHeight, finalDistance, blossom, flowerYaw, ease }
})()
