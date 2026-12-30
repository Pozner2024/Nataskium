import { readFile, writeFile } from 'node:fs/promises'
const source = name => new URL(name, import.meta.url)
let html = await readFile(source('index.html'), 'utf8')
for (const [tag, src] of html.matchAll(/<script src="([\w.-]+)"><\/script>/g)) {
  const script = await readFile(source(src), 'utf8')
  if (/<\/script/i.test(script)) throw Error(src)
  html = html.replace(tag, () => '<script>\n' + script + '\n</script>')
}
for (const name of ['onest-latin.woff2', 'onest-cyrillic.woff2']) {
  const font = await readFile(source(name))
  html = html.replace(name, () => 'data:font/woff2;base64,' + font.toString('base64'))
}
const license = await readFile(source('Onest-OFL.txt'), 'utf8')
html = html.replace('</style>', () => '/*' + license + '*/\n</style>')
for (const name of ['coast.webp', 'dusk.webp', 'blossom.webp', 'canopy.webp']) {
  if (!html.includes("'" + name + "'")) throw Error('Missing reference to ' + name)
  const img = await readFile(source(name))
  html = html.replace("'" + name + "'", () => "'data:image/webp;base64," + img.toString('base64') + "'")
}
if (html.includes('<script src=') || !html.includes('data:image/webp;base64,')) throw Error('Missing resources')
await writeFile(source('../blossom.html'), html)
console.log(Buffer.byteLength(html), 'bytes')
