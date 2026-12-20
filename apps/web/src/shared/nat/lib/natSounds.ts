// Звуки синтезируются на лету через Web Audio — без файлов и библиотек
const MASTER_VOLUME = 0.5
const SILENCE = 0.0001
const CLICK_LENGTH_S = 0.012

// Щелчки храповика редеют вместе с замедлением шестерёнок после нажатия
const GEAR_DURATION_S = 0.8
const GEAR_FIRST_CLICK_GAP_S = 0.025
const GEAR_CLICK_GAP_GROWTH = 1.15
const GEAR_CLICK_FILTER_HZ = 3200
const GEAR_CLICK_VOLUME = 0.35
const GEAR_FADE_S = 0.008
const WHIRR_START_HZ = 150
const WHIRR_END_HZ = 55
const WHIRR_FILTER_HZ = 600
const WHIRR_VOLUME = 0.12

const SWITCH_FILTER_HZ = 1800
const SWITCH_VOLUME = 0.5
const BULB_ON_NOTES = [
  { delayS: 0.03, frequencyHz: 1046.5 },
  { delayS: 0.11, frequencyHz: 1568 },
]
const BULB_NOTE_VOLUME = 0.18
const BULB_NOTE_DURATION_S = 0.6
const BULB_OFF_START_HZ = 660
const BULB_OFF_END_HZ = 330
const BULB_OFF_DELAY_S = 0.02
const BULB_OFF_DURATION_S = 0.25
const BULB_OFF_VOLUME = 0.12

// «Поп» — быстрый взлёт тона, как лопнувший пузырь
const POP_START_HZ = 250
const POP_END_HZ = 800
const POP_DURATION_S = 0.07
const POP_VOLUME = 0.4
const CHIRP_DELAY_S = 0.1
const CHIRP_START_HZ = 1400
const CHIRP_END_HZ = 2100
const CHIRP_DURATION_S = 0.12
const CHIRP_VOLUME = 0.15

// Воздушный «вжух» и 4 переливающиеся нотки под оборот иконок Ната-выпускника
export const STUDY_ORBIT_DURATION_S = 1.65
const STUDY_WHOOSH_PEAK_RATIO = 0.45
const STUDY_WHOOSH_LOW_HZ = 320
const STUDY_WHOOSH_PEAK_HZ = 1450
const STUDY_WHOOSH_Q = 1.8
const STUDY_WHOOSH_VOLUME = 0.22
const STUDY_CHIME_NOTES_HZ = [523.25, 659.25, 783.99, 1046.5]
const STUDY_CHIME_FIRST_DELAY_S = 0.16
const STUDY_CHIME_GAP_S = 0.32
const STUDY_CHIME_DURATION_S = 0.42
const STUDY_CHIME_VOLUME = 0.11

const PUZZLE_NOTES_HZ = [392, 523.25, 659.25, 784]
const PUZZLE_CLICK_VOLUME = 0.095
const PUZZLE_NOTE_VOLUME = 0.085
const PUZZLE_NOTE_S = 0.16
const PUZZLE_FINISH_S = 0.48
const PUZZLE_FADE_S = 0.008

const GLASS_LEAD_HZ = 587.33
const GLASS_FINISH_HZ = 739.99
const GLASS_GAP_S = 0.1
const GLASS_NOTE_S = 0.17
const GLASS_FINISH_S = 0.25
const GLASS_VOLUME = 0.04
const GLASS_FADE_S = 0.008

const EXPLORER_FADE_S = 0.008
const EXPLORER_FOCUS_VOLUME = 0.035
const EXPLORER_FOCUS_HZ = 392
const EXPLORER_TONES = {
  atom: [
    { delayS: 0, durationS: 0.32, fromHz: 784, toHz: 784, volume: 0.09 },
    { delayS: 0.09, durationS: 0.38, fromHz: 1175, toHz: 1175, volume: 0.065 },
  ],
  cube: [
    { delayS: 0, durationS: 0.13, fromHz: 370, toHz: 220, volume: 0.14 },
    { delayS: 0.14, durationS: 0.15, fromHz: 494, toHz: 294, volume: 0.11 },
  ],
  earth: [
    { delayS: 0, durationS: 0.08, fromHz: 960, toHz: 480, volume: 0.075 },
    { delayS: 0.13, durationS: 0.08, fromHz: 1140, toHz: 570, volume: 0.075 },
  ],
  flask: [
    { delayS: 0, durationS: 0.16, fromHz: 260, toHz: 1080, volume: 0.13 },
    { delayS: 0.12, durationS: 0.15, fromHz: 440, toHz: 1480, volume: 0.1 },
    { delayS: 0.29, durationS: 0.13, fromHz: 580, toHz: 1760, volume: 0.08 },
  ],
  quill: [],
}
const CLAW_CLICK_VOLUME = 0.09
const QUILL_FILTER_HZ = 2300
const QUILL_VOLUME = 0.075
const QUILL_STROKES = [
  { delayS: 0, durationS: 0.32 },
  { delayS: 0.53, durationS: 0.27 },
  { delayS: 1.49, durationS: 0.23 },
]

const BRUSH_MIN_STROKE_S = 0.06
const BRUSH_TOUCH_HZ = 940
const BRUSH_SWEEP_HZ = 1480
const BRUSH_LIFT_HZ = 810
const BRUSH_FILTER_Q = 0.8
const BRUSH_VOLUME = 0.11
const BRUSH_PEAK_RATIO = 0.31
const BRUSH_FADE_S = 0.008
const BRUSH_STOP_S = 0.024
const DIP_DURATION_S = 0.12
const DIP_SPLASH_VOLUME = 0.075

const CODE_PULSE_NOTES = [
  { delayS: 0, durationS: 0.11, fromHz: 620, toHz: 710, volume: 0.075 },
  { delayS: 0.095, durationS: 0.17, fromHz: 790, toHz: 980, volume: 0.065 },
]
const CODE_PULSE_FADE_S = 0.008

// Мягкий созвучный блик: основной тон и два лёгких обертона, без отдельной мелодии.
const SATURN_CHIME_VOICES = [
  { hz: 392, volume: 0.068, attackS: 0.042, durationS: 0.56 },
  { hz: 587.33, volume: 0.032, attackS: 0.065, durationS: 0.43 },
  { hz: 1174.66, volume: 0.014, attackS: 0.09, durationS: 0.31 },
]
// Один короткий звон: верхний негармонический призвук уходит быстрее основного.
const ATOM_SPARK_VOICES = [
  { hz: 987.77, volume: 0.075, attackS: 0.009, durationS: 0.24 },
  { hz: 2260, volume: 0.02, attackS: 0.004, durationS: 0.09 },
]
// Две негромкие ноты, как короткая музыкальная точка при сборке фразы.
const LETTERS_CHIME_VOICES = [
  { hz: 523.25, volume: 0.047, attackS: 0.023, durationS: 0.16 },
  { hz: 659.25, volume: 0.045, attackS: 0.026, durationS: 0.24, delayS: 0.10 },
]
const CHIME_FADE_S = 0.008
const CHIME_STOP_S = 0.024
const STOP_BUFFER_S = 0.024

interface ChimeVoice {
  hz: number
  volume: number
  attackS: number
  durationS: number
  delayS?: number
}

let context: AudioContext | null = null
let clickBuffer: AudioBuffer | null = null
let whooshBuffer: AudioBuffer | null = null

interface SoundGroup {
  master: GainNode
  track(source: AudioScheduledSourceNode, end: number, ownedNodes?: AudioNode[]): void
  addShared(node: AudioNode): void
  stop(immediately?: boolean): void
}

function getContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  try {
    context ??= new AudioCtx()
    // Браузер разрешает звук только после действия пользователя — все звуки Ната играют по нажатию.
    // Кроме suspended бывает interrupted (iOS Safari после звонка); без звука Нат просто молчит
    if (context.state !== 'running') context.resume().catch(() => {})
    return context
  } catch {
    return null
  }
}

function createMaster(ctx: AudioContext) {
  const master = ctx.createGain()
  master.gain.value = MASTER_VOLUME
  master.connect(ctx.destination)
  return master
}

function createSoundGroup(ctx: AudioContext, fadeS: number): SoundGroup {
  const master = createMaster(ctx)
  const active = new Map<AudioScheduledSourceNode, number>()
  const sharedNodes: AudioNode[] = [master]
  let maxEnd = 0

  function track(source: AudioScheduledSourceNode, end: number, ownedNodes: AudioNode[] = []) {
    active.set(source, end)
    if (end > maxEnd) maxEnd = end
    source.onended = () => {
      source.disconnect()
      for (const node of ownedNodes) node.disconnect()
      active.delete(source)
      if (!active.size) {
        for (const node of sharedNodes) node.disconnect()
      }
    }
  }

  function addShared(node: AudioNode) {
    sharedNodes.push(node)
  }

  function stop(immediately = false) {
    if (!active.size) return
    const now = ctx.currentTime
    if (now >= maxEnd) return
    const shouldFade = !immediately && ctx.state === 'running'
    if (shouldFade) {
      master.gain.setTargetAtTime(0, now, fadeS)
    } else {
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(0, now)
    }
    const stopLimit = shouldFade ? now + STOP_BUFFER_S : now
    for (const [source, end] of active) {
      try {
        source.stop(Math.min(end, stopLimit))
      } catch {
        // Узел мог уже завершиться до прихода события onended.
      }
    }
  }

  return { master, track, addShared, stop }
}

function createClickBuffer(ctx: AudioContext) {
  const length = Math.round(ctx.sampleRate * CLICK_LENGTH_S)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
  }
  return buffer
}

function createWhooshBuffer(ctx: AudioContext) {
  const length = Math.round(ctx.sampleRate * STUDY_ORBIT_DURATION_S)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1
  }
  return buffer
}

function playWhoosh(ctx: AudioContext, group: SoundGroup, start: number) {
  whooshBuffer ??= createWhooshBuffer(ctx)
  const peak = start + STUDY_ORBIT_DURATION_S * STUDY_WHOOSH_PEAK_RATIO
  const end = start + STUDY_ORBIT_DURATION_S

  const source = ctx.createBufferSource()
  source.buffer = whooshBuffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = STUDY_WHOOSH_LOW_HZ
  filter.Q.value = STUDY_WHOOSH_Q
  const gain = ctx.createGain()
  gain.gain.value = SILENCE

  filter.frequency.setValueAtTime(STUDY_WHOOSH_LOW_HZ, start)
  filter.frequency.exponentialRampToValueAtTime(STUDY_WHOOSH_PEAK_HZ, peak)
  filter.frequency.exponentialRampToValueAtTime(STUDY_WHOOSH_LOW_HZ, end)

  gain.gain.setValueAtTime(SILENCE, start)
  gain.gain.exponentialRampToValueAtTime(STUDY_WHOOSH_VOLUME, peak)
  gain.gain.exponentialRampToValueAtTime(SILENCE, end)

  source.connect(filter).connect(gain).connect(group.master)
  group.track(source, end, [filter, gain])
  source.start(start)
  source.stop(end)
}

function playClick(ctx: AudioContext, group: SoundGroup, output: AudioNode, time: number, volume: number) {
  clickBuffer ??= createClickBuffer(ctx)
  const source = ctx.createBufferSource()
  source.buffer = clickBuffer
  const gain = ctx.createGain()
  gain.gain.value = volume
  source.connect(gain).connect(output)
  group.track(source, time + CLICK_LENGTH_S, [gain])
  source.start(time)
}

function playTone(
  ctx: AudioContext,
  group: SoundGroup,
  start: number,
  duration: number,
  from: number,
  to: number,
  volume: number,
) {
  const end = start + duration
  const oscillator = ctx.createOscillator()
  oscillator.type = 'sine'
  oscillator.frequency.value = from
  const gain = ctx.createGain()
  gain.gain.value = SILENCE

  oscillator.frequency.setValueAtTime(from, start)
  oscillator.frequency.exponentialRampToValueAtTime(to, end)
  gain.gain.setValueAtTime(volume, start)
  gain.gain.exponentialRampToValueAtTime(SILENCE, end)

  oscillator.connect(gain).connect(group.master)
  group.track(oscillator, end, [gain])
  oscillator.start(start)
  oscillator.stop(end)
}

function playSwitchClick(ctx: AudioContext, group: SoundGroup, time: number) {
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = SWITCH_FILTER_HZ
  filter.connect(group.master)
  group.addShared(filter)
  playClick(ctx, group, filter, time, SWITCH_VOLUME)
}

function playRatchet(ctx: AudioContext, group: SoundGroup, start: number) {
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = GEAR_CLICK_FILTER_HZ
  filter.connect(group.master)
  group.addShared(filter)

  let time = 0
  let gap = GEAR_FIRST_CLICK_GAP_S
  while (time < GEAR_DURATION_S) {
    playClick(ctx, group, filter, start + time, GEAR_CLICK_VOLUME * (1 - time / GEAR_DURATION_S))
    time += gap
    gap *= GEAR_CLICK_GAP_GROWTH
  }
}

function playWhirr(ctx: AudioContext, group: SoundGroup, start: number) {
  const end = start + GEAR_DURATION_S
  const oscillator = ctx.createOscillator()
  oscillator.type = 'sawtooth'
  oscillator.frequency.value = WHIRR_START_HZ
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = WHIRR_FILTER_HZ
  const gain = ctx.createGain()
  gain.gain.value = WHIRR_VOLUME

  oscillator.frequency.exponentialRampToValueAtTime(WHIRR_END_HZ, end)
  gain.gain.setValueAtTime(WHIRR_VOLUME, start)
  gain.gain.exponentialRampToValueAtTime(SILENCE, end)

  oscillator.connect(filter).connect(gain).connect(group.master)
  group.track(oscillator, end, [filter, gain])
  oscillator.start(start)
  oscillator.stop(end)
}

// Аудиоконтекст разблокируется по нажатию, а мазок начинается только после погружения кисти в краску.
export function preparePainterStrokeSound() {
  const ctx = getContext()
  if (!ctx) return

  return (remainingS: number) => {
    const durationS = Math.min(remainingS, STUDY_ORBIT_DURATION_S)
    // Не ставим звук в очередь на случай, когда браузер разрешит его позже.
    if (ctx.state !== 'running' || !Number.isFinite(durationS) || durationS < BRUSH_MIN_STROKE_S) return

    whooshBuffer ??= createWhooshBuffer(ctx)
    const start = ctx.currentTime
    const peak = start + durationS * BRUSH_PEAK_RATIO
    const end = start + durationS
    const source = ctx.createBufferSource()
    source.buffer = whooshBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = BRUSH_FILTER_Q
    filter.frequency.setValueAtTime(BRUSH_TOUCH_HZ, start)
    filter.frequency.exponentialRampToValueAtTime(BRUSH_SWEEP_HZ, peak)
    filter.frequency.exponentialRampToValueAtTime(BRUSH_LIFT_HZ, end)

    const pressure = ctx.createGain()
    pressure.gain.setValueAtTime(SILENCE, start)
    pressure.gain.exponentialRampToValueAtTime(BRUSH_VOLUME, peak)
    pressure.gain.exponentialRampToValueAtTime(SILENCE, end)

    const master = createMaster(ctx)
    source.connect(filter).connect(pressure).connect(master)
    let ended = false
    let cancelled = false
    source.onended = () => {
      ended = true
      source.disconnect()
      filter.disconnect()
      pressure.disconnect()
      master.disconnect()
    }
    source.start(start)
    source.stop(end)

    return (immediately = false) => {
      if (ended || cancelled) return
      cancelled = true
      const now = ctx.currentTime
      if (immediately || ctx.state !== 'running') {
        source.stop(now)
        return
      }
      master.gain.setTargetAtTime(0, now, BRUSH_FADE_S)
      source.stop(Math.min(end, now + BRUSH_STOP_S))
    }
  }
}

export function preparePainterDipSound() {
  if (getContext()) return playPainterDipSound
}

function playPainterDipSound() {
  // Нажатие уже разблокировало контекст. Не воспроизводим запоздалый звук касания.
  const ctx = context
  if (ctx?.state !== 'running') return

  const start = ctx.currentTime
  const end = start + DIP_DURATION_S
  const master = createMaster(ctx)
  // Лёгкая капля без низкого тона, который звучал как удар.
  whooshBuffer ??= createWhooshBuffer(ctx)
  const splash = ctx.createBufferSource()
  splash.buffer = whooshBuffer
  const wet = ctx.createBiquadFilter()
  wet.type = 'bandpass'
  wet.Q.value = 1.2
  wet.frequency.setValueAtTime(1650, start)
  wet.frequency.exponentialRampToValueAtTime(950, start + 0.064)
  const splashGain = ctx.createGain()
  splashGain.gain.setValueAtTime(SILENCE, start)
  splashGain.gain.linearRampToValueAtTime(DIP_SPLASH_VOLUME, start + 0.018)
  splashGain.gain.exponentialRampToValueAtTime(SILENCE, end)
  splash.connect(wet).connect(splashGain).connect(master)

  let ended = false
  let cancelled = false
  splash.onended = () => {
    ended = true
    splash.disconnect()
    wet.disconnect()
    splashGain.disconnect()
    master.disconnect()
  }
  splash.start(start)
  splash.stop(end)

  return (immediately = false) => {
    if (ended || cancelled) return
    cancelled = true
    const now = ctx.currentTime
    const shouldFade = !immediately && ctx.state === 'running'
    if (shouldFade) master.gain.setTargetAtTime(0, now, BRUSH_FADE_S)
    splash.stop(Math.min(end, shouldFade ? now + BRUSH_STOP_S : now))
  }
}

export function playCodePulseSound() {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, CODE_PULSE_FADE_S)
  const start = ctx.currentTime
  for (const note of CODE_PULSE_NOTES) {
    playTone(ctx, group, start + note.delayS, note.durationS, note.fromHz, note.toHz, note.volume)
  }
  return group.stop
}

function playChime(voices: readonly ChimeVoice[]) {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const start = ctx.currentTime
  const playing = new Map<OscillatorNode, number>()
  for (const voice of voices) {
    const noteStart = start + (voice.delayS ?? 0)
    const end = noteStart + voice.durationS
    const oscillator = ctx.createOscillator()
    const envelope = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = voice.hz
    envelope.gain.setValueAtTime(SILENCE, noteStart)
    envelope.gain.exponentialRampToValueAtTime(voice.volume, noteStart + voice.attackS)
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end)
    oscillator.connect(envelope).connect(master)

    playing.set(oscillator, end)
    oscillator.onended = () => {
      oscillator.disconnect()
      envelope.disconnect()
      playing.delete(oscillator)
      if (!playing.size) master.disconnect()
    }
    oscillator.start(noteStart)
    oscillator.stop(end)
  }

  return (immediately = false) => {
    if (!playing.size) return
    const now = ctx.currentTime
    const shouldFade = !immediately && ctx.state === 'running'
    if (shouldFade) master.gain.setTargetAtTime(0, now, CHIME_FADE_S)
    for (const [oscillator, end] of playing) {
      oscillator.stop(Math.min(end, shouldFade ? now + CHIME_STOP_S : now))
    }
  }
}

export function playSaturnChimeSound() {
  return playChime(SATURN_CHIME_VOICES)
}

export function playAtomSparkSound() {
  return playChime(ATOM_SPARK_VOICES)
}

export function playLettersChimeSound() {
  return playChime(LETTERS_CHIME_VOICES)
}

export function playGearSound() {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, GEAR_FADE_S)
  const start = ctx.currentTime
  playRatchet(ctx, group, start)
  playWhirr(ctx, group, start)

  return group.stop
}

export function playBulbOnSound() {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, GEAR_FADE_S)
  const start = ctx.currentTime
  playSwitchClick(ctx, group, start)
  for (const note of BULB_ON_NOTES) {
    playTone(ctx, group, start + note.delayS, BULB_NOTE_DURATION_S, note.frequencyHz, note.frequencyHz, BULB_NOTE_VOLUME)
  }
}

export function playBulbOffSound() {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, GEAR_FADE_S)
  const start = ctx.currentTime
  playSwitchClick(ctx, group, start)
  playTone(ctx, group, start + BULB_OFF_DELAY_S, BULB_OFF_DURATION_S, BULB_OFF_START_HZ, BULB_OFF_END_HZ, BULB_OFF_VOLUME)
}

export function playGreetingSound() {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, GEAR_FADE_S)
  const start = ctx.currentTime
  playTone(ctx, group, start, POP_DURATION_S, POP_START_HZ, POP_END_HZ, POP_VOLUME)
  playTone(ctx, group, start + CHIRP_DELAY_S, CHIRP_DURATION_S, CHIRP_START_HZ, CHIRP_END_HZ, CHIRP_VOLUME)
}

export function playStudyOrbitSound(direction: 1 | -1 = 1) {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, GEAR_FADE_S)
  const start = ctx.currentTime
  playWhoosh(ctx, group, start)

  const notes = direction === 1 ? STUDY_CHIME_NOTES_HZ : [...STUDY_CHIME_NOTES_HZ].reverse()
  notes.forEach((frequencyHz, index) => {
    const delayS = STUDY_CHIME_FIRST_DELAY_S + index * STUDY_CHIME_GAP_S
    playTone(ctx, group, start + delayS, STUDY_CHIME_DURATION_S, frequencyHz, frequencyHz, STUDY_CHIME_VOLUME)
  })
}

export function playPuzzleSound(delaysS: readonly number[]) {
  if (!delaysS.length) return
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, PUZZLE_FADE_S)
  const start = ctx.currentTime
  const notes = PUZZLE_NOTES_HZ.slice(-delaysS.length)
  notes.forEach((hz, index) => {
    const delay = delaysS[index]
    if (delay === undefined) return
    const duration = index === notes.length - 1 ? PUZZLE_FINISH_S : PUZZLE_NOTE_S
    playClick(ctx, group, group.master, start + delay, PUZZLE_CLICK_VOLUME)
    playTone(ctx, group, start + delay, duration, hz, hz, PUZZLE_NOTE_VOLUME)
  })

  return group.stop
}

export function playKaleidoscopeSound(joinS: number) {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, GLASS_FADE_S)
  const finish = ctx.currentTime + Math.max(0, joinS)
  if (joinS >= GLASS_GAP_S) {
    playTone(ctx, group, finish - GLASS_GAP_S, GLASS_NOTE_S, GLASS_LEAD_HZ, GLASS_LEAD_HZ, GLASS_VOLUME)
  }
  playTone(ctx, group, finish, GLASS_FINISH_S, GLASS_FINISH_HZ, GLASS_FINISH_HZ, GLASS_VOLUME)

  return group.stop
}

function playQuill(ctx: AudioContext, group: SoundGroup, start: number) {
  whooshBuffer ??= createWhooshBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = QUILL_FILTER_HZ
  filter.connect(group.master)
  group.addShared(filter)

  for (const { delayS, durationS } of QUILL_STROKES) {
    const time = start + delayS
    const end = time + durationS
    const source = ctx.createBufferSource()
    source.buffer = whooshBuffer
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(SILENCE, time)
    gain.gain.linearRampToValueAtTime(QUILL_VOLUME, time + durationS / 2)
    gain.gain.linearRampToValueAtTime(SILENCE, end)
    source.connect(gain).connect(filter)
    group.track(source, end, [gain])
    source.start(time)
    source.stop(end)
  }
}

export function playExplorerSound(item: keyof typeof EXPLORER_TONES, flightS: number) {
  const ctx = getContext()
  if (!ctx) return

  const group = createSoundGroup(ctx, EXPLORER_FADE_S)
  const now = ctx.currentTime
  const focus = now + flightS
  playTone(ctx, group, now, flightS, EXPLORER_FOCUS_HZ, EXPLORER_FOCUS_HZ * 2, EXPLORER_FOCUS_VOLUME)

  if (item === 'quill') playQuill(ctx, group, focus)
  for (const note of EXPLORER_TONES[item]) {
    const time = focus + note.delayS
    if (item === 'earth') playClick(ctx, group, group.master, time, CLAW_CLICK_VOLUME)
    playTone(ctx, group, time, note.durationS, note.fromHz, note.toHz, note.volume)
  }

  return group.stop
}
