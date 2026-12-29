const DeskMotion = (() => {
  const { sin, cos, PI, max, min, tan } = Math
  const rad = PI / 180
  const clamp = x => max(0, min(1, x))
  const mix = (a, b, u) => a + (b - a) * u

  function ease(t, a, b) {
    const u = clamp((t - a) / (b - a))
    return u * u * (3 - 2 * u)
  }
  const duration = 11.6
  const finalDistance = 13.6
  const display = [32.14, 19.69]
  const summit = [.353, .444]
  const hinge = -10.3
  const axle = 1.71
  const glass = -.205
  const lidHeight = 21.3
  const open = 102 * rad
  const screenY = axle + lidHeight * .51 * sin(open) + glass * cos(open)
  const screenZ = hinge + lidHeight * .51 * cos(open) - glass * sin(open)
  const mouse = [23.6, 5.9]
  const books = [23.75, -25.5]
  const cup = [-20.2, -17.35]
  const bookSizes = [
    [21.9, 3.05, 15.9, -.08],
    [20.3, 2.48, 14.4, .052],
    [19.35, 2.82, 13.7, -.047],
  ]

  // A controlled descent decelerates just above the desk. A tilted book touches down along its lower edge first.
  function lower(t, start, end, clearance, impact) {
    const u = clamp((t - start) / (end - start))
    return clearance * (1 - u) * (1 + u - (2 - impact) * u * u)
  }

  function stackAt(t, items, tilt) {
    let y = 0
    bookSizes.forEach(([w, h, , yaw], i) => {
      const start = 2.43 + i * .29
      const contact = start + .56
      const sign = i === 1 ? -1 : 1
      const angle = sign * (.124 * (1 - ease(t, contact - .24, contact + .082)) - .011 * sin(PI * ease(t,
        contact + .08, contact + .2)))
      const lift = w * .5 * Math.abs(sin(angle))
      const dx = sign * (1 - ease(t, start, contact + .15))
      const name = 'book' + i
      const height = y + lower(t, start, contact, 78, .63) + lift
      items[name] = [books[0] + dx, height, books[1] - .46 * dx, yaw + .21 * dx]
      tilt[name] = angle
      y += h
    })
  }

  function frame(t, aspect) {
    const held = 1 - ease(t, .23, 1.04)
    const lean = -.072 * (1 - ease(t, .61, .985))
    const laptopY = lower(t, .15, .91, 79, .16) + 16.8 * Math.abs(sin(lean))
    const lid = open * ease(t, .97, 1.86) + .041 * sin(PI * ease(t, 1.56, 2.1))
    const mouseSlide = 1 - ease(t, 1.87, 2.6)
    const mouseY = lower(t, 1.76, 2.34, 76, .33)
    const tilt = { base: lean, lid: lean }
    const items = {
      desk: [0, 0, 0, 0],
      plant: [-65, -3.8, 58, 144 * rad],
      base: [3.8 * held, laptopY, 1.4 * held, -.12 * held],
      mouse: [mouse[0] + 2.68 * mouseSlide, mouseY, mouse[1] + 6 * mouseSlide, -.105 + .32 * mouseSlide],
      coaster: [cup[0], lower(t, 3.54, 4.14, 74, .44), cup[1], 0],
      mug: [cup[0], lower(t, 3.83, 4.64, 76, .058), cup[1], -.49 + .27 * (1 - ease(t, 3.94, 4.64))],
    }
    items.lid = items.base
    stackAt(t, items, tilt)
    const orbit = ease(t, 4.91, 8.62)
    const approach = ease(t, 8.28, 10.69)
    const aim = ease(t, 5.25, 8.9)
    const yaw = (148 - 4 * ease(t, 0, 5)) * (1 - orbit) * rad
    const elevation = (16 + 3 * ease(t, 0, 5) + 10 * sin(PI * orbit) - 7 * aim) * rad
    const focus = [mix(2.4, 0, aim) + 4.2 * sin(PI * aim), mix(12.6, screenY, aim), mix(-4.2, screenZ, aim)]
    const dist = mix(114 - 7 * ease(t, 0, 5) - 16 * orbit, finalDistance, approach)
    // Ease towards the summit so the peak stays inside the narrow portrait view.
    const reframe = ease(t, 8.85, 10.63)
    const raise = (.5 - summit[1]) * display[1] * reframe
    focus[0] += (summit[0] - .5) * display[0] * reframe
    focus[1] += raise * sin(open)
    focus[2] += raise * cos(open)
    const eye = [sin(yaw) * cos(elevation) * dist + focus[0], sin(elevation) * dist + focus[1], cos(yaw) * cos(
      elevation) * dist + focus[2]]
    const right = [cos(yaw), 0, -sin(yaw)]
    const up = [-sin(yaw) * sin(elevation), cos(elevation), -cos(yaw) * sin(elevation)]
    const forward = [-sin(yaw) * cos(elevation), -sin(elevation), -cos(yaw) * cos(elevation)]
    const lens = tan(30 * rad) * max(1, .5625 / aspect)
    return {
      t,
      items,
      tilt,
      lid,
      eye,
      right,
      up,
      forward,
      focusDistance: dist - 14 * ease(t, 2.4, 3.44) * (1 - ease(t, 3.75, 4.76)),
      lens,
      aspect,
      power: ease(t, 8.33, 9.03),
      reveal: ease(t, 10.69, 11.47)
    }
  }
  return { frame, duration, hinge, axle, glass, lidHeight, bookSizes, display, summit, finalDistance, ease }
})()
