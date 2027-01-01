import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { build } from 'esbuild'
import { pretendHardware } from './helpers/graphics'

const RENDERER = fileURLToPath(new URL('../../src/entities/intro-theme/crystallization/renderer.ts', import.meta.url))
// Капля, рост, пролёт между кристаллами, грань на весь экран, фон задания
const MOMENTS = [0.6, 3.5, 5.5, 7.3, 8]

type Scene = { check: (moments: number[]) => Promise<{ error: number; colors: number }[]> }

// Интро прячет ошибку сборки (сразу начинается задание), а без видеокарты и вовсе не играет,
// поэтому шейдеры проверяются отдельно: на маленьком холсте, без часов
for (const tier of ['desktop', 'mobile', 'weak']) {
  test(`Кристаллизация, ${tier}: шейдеры собираются и рисуют каждый этап`, async ({ page }) => {
    test.setTimeout(120_000)
    const { outputFiles } = await build({
      stdin: {
        contents: `import { createRenderer, loadPictures } from ${JSON.stringify(RENDERER)}
          globalThis.check = async (moments) => {
            const canvas = document.querySelector('canvas')
            const renderer = await createRenderer(canvas, await loadPictures(), '${tier}', new AbortController().signal)
            const gl = canvas.getContext('webgl2')
            const pixels = new Uint8Array(160 * 90 * 4)
            const seen = moments.map((seconds) => {
              renderer.draw(seconds)
              gl.readPixels(0, 0, 160, 90, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
              return { error: gl.getError(), colors: new Set(new Uint32Array(pixels.buffer)).size }
            })
            renderer.dispose()
            return seen
          }`,
        resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      },
      bundle: true, write: false, format: 'iife', loader: { '.webp': 'dataurl' },
    })
    await page.setContent('<canvas style="display: block; width: 160px; height: 90px"></canvas>')
    await page.evaluate(pretendHardware)
    await page.addScriptTag({ content: outputFiles[0]!.text })
    const frames = await page.evaluate((moments) => (globalThis as unknown as Scene).check(moments), MOMENTS)
    for (const { error, colors } of frames) {
      expect(error).toBe(0)
      // Чёрный или однотонный кадр — сцена не нарисована
      expect(colors).toBeGreaterThan(500)
    }
  })
}
