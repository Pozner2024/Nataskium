import { buildDesk } from './build'

self.onmessage = () => {
  const mesh = buildDesk()
  self.postMessage(mesh, { transfer: [mesh.vertices.buffer, mesh.indices.buffer] })
}
