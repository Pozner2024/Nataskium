import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const [inputFolder, outputFolder] = process.argv.slice(2).filter((arg) => arg !== '--select' && arg !== '--select-only')
const folder = resolve(inputFolder)
const output = resolve(outputFolder ?? 'apps/web/src/entities/intro-theme/chalkboard')
const RATE = 44100
// Точки контакта и длительность берём из самой анимации: звук следует рисованию.
const compiled = await build({
  entryPoints: [resolve('apps/web/src/entities/intro-theme/chalkboard/motion.ts')],
  bundle: true, format: 'esm', platform: 'node', write: false,
})
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
const { createDrawing, DURATION } = await import(moduleUrl)

function samples(file, cutoff) {
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', resolve(folder, file + '.wav'),
    '-af', 'highpass=f=110,lowpass=f=' + cutoff, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'])
  return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4)
}

// Исходный звуковой эффект drawing chalk из предыдущего прототипа: writing.wav (4.6 с).
// SHA-256 исходника: 7e156891245daabbe1a64cea178e5a94e60d227cf19ee9874e8ce23864422a55
const chalk = samples('writing', 9250)
const track = new Float32Array(Math.round(RATE * DURATION))

function cut(source, from, at, length, gain, speed = 1, fade = 0.017, target = track) {
  const first = Math.round(at * RATE)
  const scale = 10 ** (gain / 20)
  for (let i = 0; i < length * RATE; i++) {
    const sample = from * RATE + speed * i
    const n = Math.floor(sample)
    const p = sample - n
    const envelope = Math.min(1, i / (fade * RATE), (length * RATE - i) / (fade * RATE))
    const value = (1 - p) * (source[n] ?? 0) + p * (source[n + 1] ?? 0)
    target[first + i] += value * scale * envelope
  }
}

const strokes = []
for (const point of createDrawing()) {
  if (point.start) strokes.push({ start: point.time, end: point.time })
  else strokes.at(-1).end = point.time
}

// Чередуем естественные участки записи меления с разной скоростью и силой, без ударов и звука губки.
const writing = [[0.43, 1.07], [1.60, 2.77], [3.19, 4.38]]
function level(source, from, length) {
  const a = Math.round(from * RATE)
  const b = Math.min(source.length, Math.round((from + length) * RATE))
  let squared = 0
  let peak = 0
  for (let i = a; i < b; i++) {
    const value = source[i]
    squared += value * value
    peak = Math.max(peak, Math.abs(value))
  }
  return { rms: 10 * Math.log10(Math.max(1e-10, squared / Math.max(1, b - a))), peak: 20 * Math.log10(Math.max(1e-5, peak)) }
}

for (const [i, stroke] of strokes.entries()) {
  const length = stroke.end - stroke.start
  if (length <= 0) continue
  const speed = 0.95 + 0.10 * Math.sin(i * 2.1)
  const options = writing.filter(([start, end]) => end - start >= length * speed + 0.02)
  const [a, b] = options.length ? options[i % options.length] : writing[1]
  const sourceSpeed = Math.min(speed, (b - a - 0.02) / length)
  const room = b - a - length * sourceSpeed
  const sourceOffset = a + room * (0.32 + 0.27 * Math.sin(i * 3.2))
  const sourceLevel = level(chalk, sourceOffset, length * sourceSpeed)
  const gain = Math.min(20, -37.5 + 1.5 * Math.sin(i * 2.7) - sourceLevel.rms, -20 - sourceLevel.peak)
  cut(chalk, sourceOffset, stroke.start, length, gain, sourceSpeed, Math.min(0.018, length * 0.18))
}

// При выборе ответа — тихий короткий росчерк мела, поверх едва слышен тёплый деревянный контакт.
// Деревянное касание оригинально синтезировано, без музыки и внешних сэмплов.
function starColorSound() {
  const select = new Float32Array(Math.round(RATE * 0.21))
  const from = 1.94
  const duration = 0.122
  const sourceLevel = level(chalk, from, duration)
  const gain = Math.min(20, -40.5 - sourceLevel.rms, -28 - sourceLevel.peak)
  cut(chalk, from, 0.016, duration, gain, 0.97, 0.024, select)
  for (let i = 0; i < select.length; i++) {
    const t = i / RATE - 0.012
    if (t <= 0) continue
    const attack = Math.min(1, t / 0.006)
    const modes = 0.62 * Math.sin(Math.PI * 2 * 710 * t) * Math.exp(-t / 0.015)
      + 0.25 * Math.sin(Math.PI * 2 * 1280 * t) * Math.exp(-t / 0.009)
      + 0.13 * Math.sin(Math.PI * 2 * 1945 * t) * Math.exp(-t / 0.005)
    select[i] += 0.055 * attack * modes
  }
  let squared = 0
  let peak = 0
  for (const sample of select) {
    squared += sample * sample
    peak = Math.max(peak, Math.abs(sample))
  }
  const scale = Math.min(1.4, 10 ** (-41.5 / 20) / Math.sqrt(squared / select.length), 10 ** (-24 / 20) / peak)
  for (let i = 0; i < select.length; i++) select[i] *= scale
  return select
}

const targets = process.argv.includes('--select-only') ? [] : [['intro', track]]
if (process.argv.includes('--select') || process.argv.includes('--select-only')) targets.push(['select', starColorSound()])

console.log('Штрихи:', strokes.map(({ start, end }) => [start, end]))
for (const [name, data] of targets) {
  const input = Buffer.from(data.buffer)
  const args = ['-v', 'error', '-y', '-ar', String(RATE), '-ac', '1', '-f', 'f32le', '-i', 'pipe:0']
  execFileSync('ffmpeg', [...args, resolve(folder, name + '.wav')], { input })
  execFileSync('ffmpeg', [...args, '-codec:a', 'libmp3lame', '-b:a', '96k', resolve(output, name + '.mp3')], { input })
}
