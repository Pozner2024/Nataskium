import { buildBlossom } from './build'

self.onmessage = () => {
  const mesh = buildBlossom()
  self.postMessage(mesh, { transfer: [mesh.vertices.buffer, mesh.indices.buffer] })
}
