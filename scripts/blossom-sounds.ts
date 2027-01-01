// Запасные файлы звуков «Цветения» из того же синтеза, что и на сайте: npx tsx scripts/blossom-sounds.ts <папка>
// Нужен Docker с образом hyperframes-lab
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { BLOSSOM_SOUNDS } from '../apps/web/src/entities/intro-theme/blossom/sounds'

if (!process.argv[2]) throw new Error('Укажите папку для MP3')
const OUTPUT = resolve(process.argv[2])
const user = `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`

function save(name: string, wav: ArrayBuffer, bitrate: string) {
  execFileSync('docker', [
    'run', '--rm', '-i', '--network', 'none', '--user', user, '-v', `${OUTPUT}:/out`,
    '--entrypoint', 'ffmpeg', 'hyperframes-lab:latest', '-v', 'error', '-y', '-f', 'wav', '-i', '-',
    '-c:a', 'libmp3lame', '-b:a', bitrate, `/out/${name}.mp3`,
  ], { input: Buffer.from(wav) })
}

mkdirSync(OUTPUT, { recursive: true })
save('intro', BLOSSOM_SOUNDS.intro(), '96k')
save('select', BLOSSOM_SOUNDS.select(), '64k')
