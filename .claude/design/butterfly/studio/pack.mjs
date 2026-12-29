import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const versions = [
  ['butterfly-return', 'butterfly-return.html'],
  ['butterfly', 'butterfly-garden.html'],
]

// RGB stores three unrelated shadow masks. Keep them free of chroma subsampling.
const textures = {
  'garden.png': { quality: 93 },
  'materials.png': { quality: 96 },
  'wings.png': { quality: 97, alphaQuality: 100 },
  'books.png': { quality: 95 },
  'ambient.png': { lossless: true },
}

for (const [folder, output] of versions) {
  const root = new URL(folder + '/', import.meta.url)
  let html = await readFile(new URL('index.html', root), 'utf8')
  html = html.replace(/^ *<audio id="butterfly-sfx"[^>]*><\/audio>\n/m, '')
  for (const [tag, src] of html.matchAll(/<script src="([\w.-]+)"><\/script>/g)) {
    const js = await readFile(new URL(src, root), 'utf8')
    if (/<\/script/i.test(js)) throw Error('Cannot inline ' + src)
    html = html.replace(tag, () => '<script>\n' + js + '\n</script>')
  }
  const soundBytes = await readFile(new URL('sound-preview.mp3', root))
  html = html.replace("fetch('sound-preview.mp3')", () => "fetch('data:audio/mpeg;base64," + soundBytes.toString('base64') + "')")
  for (const [name, options] of Object.entries(folder === 'butterfly-return' ? {...textures, 'textbook.png': {quality: 95}, 'butterfly-sprites.webp': {}, 'book-sprite-mask.png': {lossless:true}} : textures)) {
    const path = fileURLToPath(new URL(name, root))
    const bytes = name.endsWith('.webp') ? await readFile(path) : await sharp(path).webp(options).toBuffer()
    const call = "artwork('" + name + "')"
    if (!html.includes(call)) throw Error('Missing reference to ' + name)
    html = html.replace(call, () => "artwork('data:image/webp;base64," + bytes.toString('base64') + "')")
  }
  if (/<script src=|artwork\('[^']+\.png'\)/.test(html)) throw Error('External asset in ' + output)
  await writeFile(new URL('../' + output, import.meta.url), html)
  console.log(output, (Buffer.byteLength(html) / 1024 / 1024).toFixed(2), 'MiB')
}
