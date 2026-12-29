import { buildRoom } from './build'
import { unpackModels } from './models'

self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
  const room = buildRoom(unpackModels(data))
  self.postMessage(room, { transfer: [room.vertices.buffer, room.indices.buffer] })
}
