import { cameraAt } from './camera'
import { develop, type FilmSize, type Photo, type Shot } from './film'
import { planRoute } from './route'
import { buildMonument, type Monument } from './shapes'
import { GROUND, nearDunes } from './terrain'

export type Task =
  | { kind: 'shot'; monument: Monument; size: FilmSize; photo: Photo }
  | { kind: 'route'; from: Shot; to: Shot; count: number; seed: number }

// Дюны у всех построек одни
let ground: ReturnType<typeof nearDunes> | undefined

self.onmessage = ({ data }: MessageEvent<Task>) => {
  if (data.kind === 'route') {
    const route = planRoute(data.from, data.to, data.count, data.seed)
    self.postMessage(route, { transfer: [route] })
    return
  }
  ground ??= nearDunes(GROUND.columns, GROUND.rows)
  const shot = develop(buildMonument(data.monument), ground, cameraAt(0), data.size, data.photo)
  self.postMessage(shot, { transfer: [shot.positions.buffer, shot.colors.buffer] })
}
