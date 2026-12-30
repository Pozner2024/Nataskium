function createDeskArt(canopy) {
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
  g.drawImage(canopy, 0, 1024, 1264, 1024)
  return atlas
}
