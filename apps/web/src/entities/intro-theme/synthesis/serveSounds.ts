// Сторона воркера: звуки считаются по порядку и отдаются по одному, нужные раньше — первыми
export type SoundMakers = Record<string, () => ArrayBuffer>
export type SynthesizedSound = { name: string; wav: ArrayBuffer }

export function serveSounds(makers: SoundMakers): void {
  const scope = self as unknown as { postMessage: (message: SynthesizedSound, transfer: Transferable[]) => void }
  for (const [name, make] of Object.entries(makers)) {
    const wav = make()
    scope.postMessage({ name, wav }, [wav])
  }
}
