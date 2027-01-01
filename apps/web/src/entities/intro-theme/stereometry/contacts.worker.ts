import { bakeContactMap } from './contactMap'
import type { ContactRequest } from './prepareContacts'

self.onmessage = ({ data }: MessageEvent<ContactRequest>) => {
  const street = bakeContactMap(data.street)
  const city = bakeContactMap(data.city)
  self.postMessage({ street, city }, { transfer: [street.buffer as ArrayBuffer, city.buffer as ArrayBuffer] })
}
