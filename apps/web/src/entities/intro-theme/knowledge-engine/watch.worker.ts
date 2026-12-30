import { buildWatch } from './watch'

self.onmessage = ({ data: light }: MessageEvent<boolean>) => {
  const watch = buildWatch(light)
  self.postMessage(watch, { transfer: [watch.vertices.buffer, watch.indices.buffer] })
}
