import { encode } from 'uqr'

const QR_BORDER_MODULES = 2
const PNG_TARGET_SIZE = 512
const QR_DARK_COLOR = '#1a2140'
const QR_LIGHT_COLOR = '#ffffff'

export interface EncodedQr {
  data: boolean[][]
  size: number
  path: string
}

export function encodeActivityQr(url: string): EncodedQr {
  const { data, size } = encode(url, { ecc: 'M', border: QR_BORDER_MODULES })
  const commands: string[] = []
  for (let y = 0; y < size; y++) {
    const row = data[y]
    if (!row) continue
    for (let x = 0; x < size; x++) {
      if (row[x]) commands.push(`M${x} ${y}h1v1h-1z`)
    }
  }
  return { data, size, path: commands.join('') }
}

export function downloadActivityQrPng(url: string, joinCode?: string | null): void {
  const { data, size } = encodeActivityQr(url)
  const scale = Math.max(1, Math.floor(PNG_TARGET_SIZE / size))
  const canvasSize = size * scale
  const canvas = document.createElement('canvas')
  canvas.width = canvasSize
  canvas.height = canvasSize
  const context = canvas.getContext('2d')
  if (!context) return

  context.fillStyle = QR_LIGHT_COLOR
  context.fillRect(0, 0, canvasSize, canvasSize)
  context.fillStyle = QR_DARK_COLOR
  for (let y = 0; y < size; y++) {
    const row = data[y]
    if (!row) continue
    for (let x = 0; x < size; x++) {
      if (row[x]) context.fillRect(x * scale, y * scale, scale, scale)
    }
  }

  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download = joinCode ? `nataskium-${joinCode}-qr.png` : 'nataskium-qr.png'
  link.click()
}
