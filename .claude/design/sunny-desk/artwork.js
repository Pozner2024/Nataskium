function createDeskArt() {
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = 2048
  const g = atlas.getContext('2d')
  const { PI, sin } = Math

  function oval(x, y, rx, ry, c, angle = 0) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, angle, 0, 2 * PI)
    g.fillStyle = c
    g.fill()
  }

  function fill(c, path) {
    g.fillStyle = c
    g.fill(new Path2D(path))
  }

  function stroke(c, width, path) {
    g.lineWidth = width
    g.strokeStyle = c
    g.stroke(new Path2D(path))
  }
  const keys = [
    ['esc', '☼', '☀', '▦', '⌕', '◉', '☾', '◀', '▶', '▶▶', '◁', '−', '+', '○'],
    [...'~1234567890-=', '⌫'],
    ['⇥', ...'QWERTYUIOP[]\\'],
    ['⇪', ...'ASDFGHJKL;', "'", "↵"],
    ['⇧', ...'ZXCVBNM,./', '⇧'],
    ['◎', '⌃', '⌥', '⌘', '', '⌘', '⌥', '◂', '▴', '▸']
  ]
  g.fillStyle = '#28272b'
  g.fillRect(0, 0, 2048, 1024)
  g.fillStyle = '#fff9ed'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  keys.forEach((row, j) => row.forEach((key, i) => {
    g.font = j ? '500 45px sans-serif' : '500 40px sans-serif'
    g.fillText(key, 128 * i + 64, 128 * j + 65)
  }))

  // Three spines share a foil mask. The cover itself is plain book cloth.
  g.save()
  g.fillStyle = '#000'
  g.fillRect(0, 1024, 768, 1024)
  g.fillStyle = '#fff'
  g.strokeStyle = '#fff'
  for (let i = 0; i < 3; i++) {
    const y = 1024 + 64 + 128 * i
    for (const x of [51, 63, 179, 589, 705, 717]) {
      const weight = (x === 63 || x === 705) ? 6 : 3
      g.fillRect(x, y - 64, weight, 128)
    }
    g.font = 'bold 59px Georgia, serif'
    g.fillText(['III', 'II', 'I'][i], 384, y + 3)
    for (const x of [253, 515]) g.fillRect(x - 53, y, 106, 2)
  }
  g.translate(0, 1408)
  for (const inset of [36, 46]) {
    g.lineWidth = inset === 36 ? 4 : 1.75
    g.strokeRect(inset, inset + 34, 768 - 2 * inset, 640 - 2 * inset - 34)
  }
  g.restore()

  // Sun enamel pin on the outer face of the display.
  g.save()
  g.translate(1024, 1280)
  g.lineCap = 'round'
  for (let i = 0; i < 12; i++) {
    g.rotate(PI / 6)
    stroke('#fffbed', 46, 'M0 145 L0 191')
    stroke('#e99125', 22, 'M0 145 L0 191')
  }
  oval(0, 0, 134, 134, '#fffcf0')
  oval(0, 0, 121, 121, '#ffc540')
  for (const x of [-43, 43]) oval(x, -6, 9, 13, '#472e1c')
  stroke('#472e1c', 10, 'M-23 23 Q0 54 23 23')
  g.restore()

  // Latte rosetta on a ring of crema.
  g.save()
  g.translate(1664, 1408)
  const coffee = g.createRadialGradient(-26, 12, 32, 0, 0, 385)
  for (const [u, c] of [[0, '#c37541'], [.76, '#aa582c'], [.9, '#773515'], [.96, '#cc8550'], [1, '#552b1a']]) coffee
    .addColorStop(u, c)
  oval(0, 0, 385, 385, coffee)
  g.rotate(-.53)
  for (let i = 0; i < 10; i++) {
    const y = 197 - 41 * i,
      w = 119 + 122 * sin(i * .36)
    for (const s of [-1, 1]) {
      g.save()
      g.translate(0, y)
      g.scale(s * w / 200, 1)
      fill('#fff2cd', 'M-4 30 C30 -9 169 6 199 -110 C212 -9 110 33 -4 42')
      g.restore()
    }
  }
  fill('#fff6de', 'M0 -95 C-225 -232 -23 -280 0 -225 C34 -280 221 -227 0 -95 M-13 -145 Q-28 15 0 294 Q14 32 12 -145')
  g.restore()
  return atlas
}

function createWallpaper() {
  const surface = document.createElement('canvas')
  const g = surface.getContext('2d')
  surface.width = 2048
  surface.height = 1256

  function ramp(gradient, colors) {
    colors.forEach(([stop, color]) => gradient.addColorStop(stop, color))
    return gradient
  }
  g.fillStyle = ramp(g.createRadialGradient(1310, -90, 15, 1130, 270, 1310), [
    [0, '#7b9ab2'], [.32, '#385976'], [.69, '#1b334d'], [1, '#111a2a']])
  g.fillRect(0, 0, surface.width, surface.height)

  function sheet(path, points, stops, rim) {
    const edge = new Path2D(path)
    g.save()
    g.shadowColor = '#030c1eaa'
    g.shadowBlur = 67
    g.shadowOffsetY = 19
    g.fillStyle = ramp(g.createLinearGradient(...points), stops)
    g.fill(edge)
    g.shadowColor = 'transparent'
    g.lineWidth = 2
    g.strokeStyle = ramp(g.createLinearGradient(650, 0, 1510, 0), [[0, '#b3d4f500'], [.48, rim], [1, '#b3d4f500']])
    g.stroke(edge)
    g.restore()
  }

  sheet('M-30 531 C808 533 1168 418 1578 -35 H-30Z', [550, 30, 1330, 545],
    [[0, '#132641'], [.52, '#203d5c'], [.94, '#688ba7'], [1, '#a6bdc9']], '#cfdeed88')
  sheet('M-30 565 C924 373 1044 218 1239 -30 H-30Z', [668, -195, 1027, 466],
    [[0, '#0e1929'], [.51, '#1c344f'], [.83, '#456582'], [1, '#a6c4d6']], '#c1d9e866')
  sheet('M-20 440 C672 370 925 83 964 -30 H-30Z', [945, 250, 513, -48],
    [[0, '#486580'], [.65, '#182a41'], [1, '#0f1b30']], '#b3d0e59e')
  sheet('M-36 1042 C984 1232 1215 561 2090 368 V1300 H-36Z', [864, 900, 1443, 1250],
    [[0, '#617e98'], [.34, '#304d6c'], [.67, '#1a304a'], [1, '#101e32']], '#b2cfe780')
  sheet('M166 1300 C951 1003 1530 641 2100 840 V1300Z', [1025, 827, 1191, 1178],
    [[0, '#97b5c8'], [.32, '#6686a4'], [.69, '#294766'], [1, '#12253e']], '#d2e7fa99')
  sheet('M419 1300 C1064 981 1377 965 2080 648 V1310Z', [1142, 970, 1240, 1260],
    [[0, '#334f6a'], [.47, '#162a43'], [1, '#0d1d33']], '#b6d6ef77')
  return surface
}
