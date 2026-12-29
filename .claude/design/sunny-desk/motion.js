const DeskMotion = (() => {
  const { sin, cos, PI, max, min, tan } = Math
  const rad = PI / 180
  const clamp = x => max(0, min(1, x))
  const mix = (a, b, u) => a + (b - a) * u

  function ease(t, a, b) {
    const u = clamp((t - a) / (b - a))
    return u * u * (3 - 2 * u)
  }
  const duration = 10.8
  const finalDistance = 13.6
  const display = [32.14, 19.69]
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

  function drop(t, start, span, height, bounce) {
    const u = clamp((t - start) / span)
    if (u < 1) return height * (1 - u * u * (2.18 - 1.18 * u))
    const v = clamp((t - start - span) / .16)
    return 4 * bounce * v * (1 - v)
  }

  function frame(t, aspect) {
    const laptopY = drop(t, .19, .76, 80, .22)
    const lid = open * ease(t, .98, 1.82) + .039 * sin(PI * ease(t, 1.48, 1.99))
    const mouseY = drop(t, 1.78, .65, 76, .14)
    const items = {
      desk: [0, 0, 0, 0],
      plant: [-65, -9, 58, 0],
      base: [0, laptopY, 0, -.12 * (1 - ease(t, .22, .95))],
      mouse: [mouse[0], mouseY, mouse[1], -.105 + .36 * (1 - ease(t, 1.78, 2.43))],
      mug: [cup[0], drop(t, 3.78, .69, 82, .12), cup[1], -.49 + .42 * (1 - ease(t, 3.83, 4.52))],
    }
    items.lid = items.base
    let stack = 0
    bookSizes.forEach(([, h, , yaw], i) => {
      const start = 2.46 + i * .27
      items['book' + i] = [books[0], stack + drop(t, start, .58, 76, .13), books[1], yaw + .27 * (1 - ease(t,
        start, start + .58))]
      stack += h
    })
    const orbit = ease(t, 4.91, 8.62)
    const approach = ease(t, 7.74, 9.98)
    const aim = ease(t, 5.25, 8.9)
    const yaw = (148 - 4 * ease(t, 0, 5)) * (1 - orbit) * rad
    const elevation = (16 + 3 * ease(t, 0, 5) + 10 * sin(PI * orbit) - 7 * aim) * rad
    const focus = [mix(2.4, 0, aim) + 4.2 * sin(PI * aim), mix(12.6, screenY, aim), mix(-4.2, screenZ, aim)]
    const dist = mix(114 - 7 * ease(t, 0, 5) - 16 * orbit, finalDistance, approach)
    const eye = [sin(yaw) * cos(elevation) * dist + focus[0], sin(elevation) * dist + focus[1], cos(yaw) * cos(
      elevation) * dist + focus[2]]
    const right = [cos(yaw), 0, -sin(yaw)]
    const up = [-sin(yaw) * sin(elevation), cos(elevation), -cos(yaw) * sin(elevation)]
    const forward = [-sin(yaw) * cos(elevation), -sin(elevation), -cos(yaw) * cos(elevation)]
    const lens = tan(30 * rad) * max(1, .5625 / aspect)
    return {
      t,
      items,
      lid,
      eye,
      right,
      up,
      forward,
      lens,
      aspect,
      power: ease(t, 8.86, 9.62),
      reveal: ease(t, 9.94, 10.64)
    }
  }
  return { frame, duration, hinge, axle, glass, lidHeight, bookSizes, display, finalDistance, ease }
})()
