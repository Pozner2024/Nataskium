import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const output = resolve(process.argv[2])
const theme = resolve('apps/web/src/entities/intro-theme/chalkboard')
const { DURATION } = await import(pathToFileURL(resolve(theme, 'motion.ts')).href)
const portrait = process.argv[3] === 'portrait'
const tablet = process.argv[3] === 'tablet'
const width = portrait ? 540 : tablet ? 960 : 1280
const height = portrait ? 1170 : 720
const backdrop = portrait ? 'board-phone.webp' : tablet ? 'board-tablet.webp' : 'board-wide.webp'
const assets = resolve(output, 'assets')
mkdirSync(assets, { recursive: true })
for (const name of [backdrop, 'grain.webp', 'chalk.bin', 'intro.mp3']) {
  copyFileSync(resolve(theme, name), resolve(assets, name))
}
copyFileSync('node_modules/gsap/dist/gsap.min.js', resolve(assets, 'gsap.min.js'))
await build({
  bundle: true,
  stdin: {
    resolveDir: theme,
    contents: `
      import { GRAPHICS_OPTIONS } from '../stage/device'
      import { createChalkboard } from './renderer'
      import { DURATION, camera, starLayout, starProgress } from './motion'
      // В изолированной студии Docker Chromium использует программный WebGL.
      GRAPHICS_OPTIONS.failIfMajorPerformanceCaveat = false
      const canvas = document.querySelector('#slate')
      const svg = document.querySelector('#stars')
      const aspect = canvas.width / canvas.height
      const frame = camera(0, aspect)
      svg.setAttribute('viewBox', [-frame.width / 2, -frame.height / 2, frame.width, frame.height].join(' '))
      const ns = 'http://www.w3.org/2000/svg'
      const groups = starLayout(aspect).map(star => {
        const group = document.createElementNS(ns, 'g')
        for (const [stroke, scale, opacity] of [['#deded0', 1.8, .21], ['url(#chalk-grain)', 1, .92]]) {
          const path = document.createElementNS(ns, 'path')
          path.setAttribute('d', star.path)
          path.setAttribute('pathLength', '1')
          path.setAttribute('stroke', stroke)
          path.setAttribute('stroke-width', String(star.lineWidth * scale))
          path.setAttribute('stroke-opacity', String(opacity))
          group.append(path)
        }
        svg.append(group)
        return group
      })
      const clock = { time: 0 }
      let scene
      function drawStars(seconds) {
        groups.forEach((group, index) => {
          const progress = starProgress(index, seconds)
          group.style.visibility = progress ? 'visible' : 'hidden'
          group.style.setProperty('--ink-offset', String(1 - progress))
        })
      }
      function draw() { scene?.draw(clock.time) }
      const timeline = gsap.timeline({ paused: true }).to(clock, { time: DURATION, duration: DURATION, ease: 'none', onUpdate: draw })
      window.__timelines = { chalkboard: timeline }
      async function image(name) {
        const image = new Image()
        image.src = 'assets/' + name
        await image.decode()
        return image
      }
      async function init() {
        const [grain, response] = await Promise.all([image('grain.webp'), fetch('assets/chalk.bin')])
        const model = await response.arrayBuffer()
        const light = new URLSearchParams(location.search).has('light')
        scene = createChalkboard(canvas, null, grain, model, light, drawStars)
        scene.resize(canvas.width, canvas.height, 1)
        window.addEventListener('hf-seek', e => { clock.time = e.detail.time; draw() })
        draw()
        return scene
      }
      window.__hf ??= {}
      window.__hf.buildReady ??= {}
      window.__hf.buildReady.chalkboard = init()
    `,
  },
  outfile: resolve(assets, 'scene.js'),
})

writeFileSync(resolve(output, 'index.html'), `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Nataskium · Меловая доска</title>
  <style>
    body { margin: 0; background: #102b25; }
    main { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; background: #183d32 url('assets/${backdrop}') center / 100% 100% no-repeat; }
    svg, canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    svg path { fill: none; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: var(--ink-offset, 1); }
  </style>
  <script src="assets/gsap.min.js"></script>
</head>
<body>
  <main data-composition-id="chalkboard" data-width="${width}" data-height="${height}" data-start="0" data-duration="${DURATION}" data-fps="60">
    <svg id="stars" class="clip" data-start="0" data-duration="${DURATION}" data-track-index="0" xmlns="http://www.w3.org/2000/svg">
      <defs><pattern id="chalk-grain" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#f2f0e8"/><image href="assets/grain.webp" width="48" height="48" opacity=".55" preserveAspectRatio="none"/></pattern></defs>
    </svg>
    <canvas id="slate" width="${width}" height="${height}" class="clip" data-start="0" data-duration="${DURATION}" data-track-index="1"></canvas>
    <audio id="friction" src="assets/intro.mp3" class="clip" data-start="0" data-duration="${DURATION}" data-track-index="2"></audio>
  </main>
  <script src="assets/scene.js"></script>
</body>
</html>
`)
console.log(output)
