// Холст с лепестками: рисует, только пока они летят
import { onBeforeUnmount, onMounted, type ShallowRef } from 'vue'
import { loadImage } from '../stage/loadImage'
import sheet from './art/petals.webp'
import { cutSprites, type Sprites } from './petals'

export type PetalFrame = { ctx: CanvasRenderingContext2D; sprites: Sprites; size: { width: number; height: number }; now: number }

const MAX_PIXEL_RATIO = 2

// draw возвращает false, когда лепестков больше нет
export function usePetalCanvas(canvas: Readonly<ShallowRef<HTMLCanvasElement | null>>, draw: (frame: PetalFrame) => boolean) {
  const preparation = new AbortController()
  let sprites: Sprites | undefined
  let loading: Promise<void> | undefined
  let frame = 0

  async function load() {
    try {
      sprites = cutSprites(await loadImage(sheet, preparation.signal))
    } catch {
      // Картинка не загрузилась: задание идёт без лепестков, следующий ответ попробует снова
      loading = undefined
    }
  }

  function tick(now: number) {
    frame = 0
    const view = canvas.value
    const ctx = view?.getContext('2d')
    if (!view || !ctx || !sprites) return
    const { clientWidth: width, clientHeight: height } = view
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO)
    const [pixelWidth, pixelHeight] = [Math.round(width * ratio), Math.round(height * ratio)]
    if (view.width !== pixelWidth || view.height !== pixelHeight) Object.assign(view, { width: pixelWidth, height: pixelHeight })
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    if (draw({ ctx, sprites, size: { width, height }, now })) frame = requestAnimationFrame(tick)
  }

  // false — картинки ещё нет: этот лепесток пропускаем, чтобы потом не упали все разом
  async function prepare(): Promise<boolean> {
    await (loading ??= load())
    return !!sprites && !preparation.signal.aborted
  }

  function start(): boolean {
    if (!sprites) {
      void prepare()
      return false
    }
    if (!frame) frame = requestAnimationFrame(tick)
    return true
  }

  // Заранее: первый лепесток отрывается сразу после ответа
  onMounted(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) void prepare()
  })
  onBeforeUnmount(() => {
    preparation.abort()
    cancelAnimationFrame(frame)
  })

  return { prepare, start }
}
