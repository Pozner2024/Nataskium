// Расчёт песчинок в отдельном потоке: стартовый экран отвечает на нажатия, пока сцена готовится
import { bakeEras, type Layout } from './bake'

const scope = self as unknown as { onmessage: ((event: MessageEvent<Layout>) => void) | null; postMessage: (message: unknown, transfer: Transferable[]) => void }

scope.onmessage = ({ data }) => {
  const baked = bakeEras(data)
  scope.postMessage(baked, [...Object.values(baked.grains).map((grains) => grains.data), baked.seeds.buffer as ArrayBuffer])
}
