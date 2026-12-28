const HEADER_BYTES = 44
const SAMPLE_BYTES = 2
const MAX_SAMPLE = 32_767

export function createNoise(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 31 - 1
  }
}

export function peakOf(samples: Float64Array): number {
  let highest = 0
  for (const value of samples) highest = Math.max(highest, Math.abs(value))
  return highest
}

// WAV, а не готовые отсчёты: браузер сам приводит его к частоте устройства, так же как MP3
export function toWav(channels: Float64Array[], rate: number): ArrayBuffer {
  const length = channels[0]!.length
  const frameBytes = channels.length * SAMPLE_BYTES
  const file = new DataView(new ArrayBuffer(HEADER_BYTES + length * frameBytes))
  const text = (offset: number, value: string) => [...value].forEach((letter, i) => file.setUint8(offset + i, letter.charCodeAt(0)))
  text(0, 'RIFF')
  file.setUint32(4, file.byteLength - 8, true)
  text(8, 'WAVEfmt ')
  file.setUint32(16, 16, true)
  file.setUint16(20, 1, true)
  file.setUint16(22, channels.length, true)
  file.setUint32(24, rate, true)
  file.setUint32(28, rate * frameBytes, true)
  file.setUint16(32, frameBytes, true)
  file.setUint16(34, SAMPLE_BYTES * 8, true)
  text(36, 'data')
  file.setUint32(40, length * frameBytes, true)
  channels.forEach((samples, channel) => {
    for (let i = 0; i < length; i++) file.setInt16(HEADER_BYTES + i * frameBytes + channel * SAMPLE_BYTES, Math.round(samples[i]! * MAX_SAMPLE), true)
  })
  return file.buffer as ArrayBuffer
}
