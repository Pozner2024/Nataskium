import antennaUrl from './sounds/antenna.mp3?no-inline'
import dotUrl from './sounds/dot.mp3?no-inline'
import eyeUrl from './sounds/eye.mp3?no-inline'
import frameUrl from './sounds/frame.mp3?no-inline'
import headUrl from './sounds/head.mp3?no-inline'
import letterUrl from './sounds/letter.mp3?no-inline'
import selectUrl from './sounds/select.mp3?no-inline'
import signalUrl from './sounds/signal.mp3?no-inline'
import swapUrl from './sounds/swap.mp3?no-inline'
import wrongUrl from './sounds/wrong.mp3?no-inline'
import type { IntroSound, IntroSoundName } from '../types'

// ?no-inline: файлы всегда отдельными адресами, не data:-URI (fetch подчиняется connect-src в CSP)
// Громкость каждого звука подобрана в прототипе hyperframes-lab (набор A, источники — sounds/SOURCES.md)
const SOUNDS: Record<IntroSoundName, { url: string; volume: number }> = {
  head: { url: headUrl, volume: 0.7 },
  antenna: { url: antennaUrl, volume: 0.45 },
  eye: { url: eyeUrl, volume: 0.35 },
  letter: { url: letterUrl, volume: 0.3 },
  dot: { url: dotUrl, volume: 0.6 },
  signal: { url: signalUrl, volume: 0.4 },
  frame: { url: frameUrl, volume: 0.5 },
  // Лёгкий стеклянный звук с плавно растущим тоном (playbackRate задаётся в entrance.ts)
  answer: { url: letterUrl, volume: 0.18 },
  // Смена вопроса звучит на каждом вопросе: короткий и тихий, почти фоном
  swap: { url: swapUrl, volume: 0.15 },
  select: { url: selectUrl, volume: 0.4 },
  correct: { url: dotUrl, volume: 0.6 },
  wrong: { url: wrongUrl, volume: 0.5 },
}

function decodeAudio(audio: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const maybePromise = audio.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined
    if (maybePromise && typeof maybePromise.then === 'function') {
      void maybePromise.then(resolve, reject)
    }
  })
}

// Звуки темы через Web Audio: точный момент старта и общий выключатель.
// unlock вызывается в обработчике нажатия «Начать»: браузеры разрешают звук только после жеста пользователя
export function createNataskiumSound(): IntroSound {
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let enabled = true
  let muted = false
  const buffers = new Map<string, AudioBuffer>()
  const rawBuffers = new Map<string, Promise<ArrayBuffer | null>>()
  const playing = new Set<AudioBufferSourceNode>()

  function uniqueUrls(): string[] {
    return [...new Set(Object.values(SOUNDS).map(sound => sound.url))]
  }

  async function download(url: string): Promise<ArrayBuffer | null> {
    try {
      const response = await fetch(url)
      if (!response.ok) {
        rawBuffers.delete(url)
        return null
      }
      return await response.arrayBuffer()
    } catch {
      rawBuffers.delete(url)
      return null
    }
  }

  function fetchRaw(url: string): Promise<ArrayBuffer | null> {
    const existing = rawBuffers.get(url)
    if (existing) return existing
    const pending = download(url)
    rawBuffers.set(url, pending)
    return pending
  }

  function preload(): void {
    if (!enabled) return
    for (const url of uniqueUrls()) void fetchRaw(url)
  }

  async function load(url: string, audio: AudioContext): Promise<void> {
    try {
      const raw = await fetchRaw(url)
      if (!raw || !enabled || context !== audio) return
      const decoded = await decodeAudio(audio, raw.slice(0))
      if (!enabled || context !== audio) return
      buffers.set(url, decoded)
    } catch {
      // Звук не загрузился — интро идёт без него
    }
  }

  function unlock(): void {
    const AudioCtx =
      typeof AudioContext !== 'undefined'
        ? AudioContext
        : (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!enabled || context || !AudioCtx) return
    context = new AudioCtx()
    master = context.createGain()
    master.gain.value = muted ? 0 : 1
    master.connect(context.destination)
    void context.resume()
    for (const url of uniqueUrls()) void load(url, context)
  }

  function play(name: IntroSoundName, playbackRate?: number): void {
    const buffer = buffers.get(SOUNDS[name].url)
    if (!enabled || !context || !master || !buffer) return
    if (context.state !== 'running') void context.resume().catch(() => {})
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = SOUNDS[name].volume
    source.buffer = buffer
    if (playbackRate !== undefined && source.playbackRate) {
      source.playbackRate.value = playbackRate
    }
    source.connect(gain).connect(master)
    source.onended = () => playing.delete(source)
    playing.add(source)
    source.start()
  }

  function setMuted(value: boolean): void {
    muted = value
    if (master) master.gain.value = value ? 0 : 1
  }

  // «Пропустить»: звучащее в интро обрывается; звуки игры (смена вопроса, ответы) дальше работают
  function stop(): void {
    for (const source of playing) {
      try {
        source.stop()
      } catch {
        /* already stopped */
      }
    }
    playing.clear()
  }

  // Уход со страницы: звук больше не нужен
  function dispose(): void {
    stop()
    enabled = false
    rawBuffers.clear()
    buffers.clear()
    void context?.close().catch(() => {})
    context = null
    master = null
  }

  return { preload, unlock, play, setMuted, stop, dispose }
}
