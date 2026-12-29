function createDeskArt(leaves) {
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
    g.font = 'bold 65px Georgia, serif'
    g.fillText(['III', 'II', 'I'][i], 384, y + 3)
    for (const x of [253, 515]) g.fillRect(x - 53, y, 106, 2)
  }
  g.translate(0, 1408)
  for (const inset of [36, 46]) {
    g.lineWidth = inset === 36 ? 4 : 1.75
    g.strokeRect(inset, inset + 34, 768 - 2 * inset, 640 - 2 * inset - 34)
  }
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
  // A two-by-two set of leaf cutouts fits between the book and coffee textures.
  g.drawImage(leaves, 776, 1032, 496, 496)
  return atlas
}

function createWallpaper(photo) {
  const desktop = document.createElement('canvas')
  desktop.width = 1586
  desktop.height = 972
  if (photo.naturalWidth) {
    const g = desktop.getContext('2d')
    const scale = Math.max(desktop.width / photo.naturalWidth, desktop.height / photo.naturalHeight)
    const w = photo.naturalWidth * scale
    const h = photo.naturalHeight * scale
    g.drawImage(photo, (desktop.width - w) / 2, (desktop.height - h) / 2, w, h)
  }
  return desktop
}
