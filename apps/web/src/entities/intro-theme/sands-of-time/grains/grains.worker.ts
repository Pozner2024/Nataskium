import { cameraAt } from './camera'
import { photograph, type LightQuality, type Shot } from './light'
import { planRoute } from './route'
import { buildMonument, type Monument } from './shapes'
import { nearDunes } from './terrain'

export type Task =
  | { kind: 'shot'; monument: Monument; quality: LightQuality }
  | { kind: 'route'; from: Shot; to: Shot; count: number; seed: number }

const GROUND_COLUMNS = 220
const GROUND_ROWS = 200

self.onmessage = ({ data }: MessageEvent<Task>) => {
  if (data.kind === 'route') {
    const route = planRoute(data.from, data.to, data.count, data.seed)
    self.postMessage(route, { transfer: [route] })
    return
  }
  const shot = photograph(buildMonument(data.monument), nearDunes(GROUND_COLUMNS, GROUND_ROWS), cameraAt(0), data.quality)
  self.postMessage(shot, { transfer: [shot.positions.buffer, shot.colors.buffer] })
}
