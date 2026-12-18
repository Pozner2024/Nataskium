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

let context: AudioContext | null = null
let clickBuffer: AudioBuffer | null = null
let whooshBuffer: AudioBuffer | null = null

function getContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  context ??= new AudioCtx()
  // Браузер разрешает звук только после действия пользователя — все звуки Ната играют по нажатию.
  // Кроме suspended бывает interrupted (iOS Safari после звонка); без звука Нат просто молчит
  if (context.state !== 'running') context.resume().catch(() => {})
  return context
}

function createMaster(ctx: AudioContext) {
  const master = ctx.createGain()
  master.gain.value = MASTER_VOLUME
  master.connect(ctx.destination)
  return master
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

function playWhoosh(ctx: AudioContext, output: AudioNode, start: number) {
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

  source.connect(filter).connect(gain).connect(output)
  source.start(start)
  source.stop(end)
}

function playClick(ctx: AudioContext, output: AudioNode, time: number, volume: number) {
  clickBuffer ??= createClickBuffer(ctx)
  const source = ctx.createBufferSource()
  source.buffer = clickBuffer
  const gain = ctx.createGain()
  gain.gain.value = volume
  source.connect(gain).connect(output)
  source.start(time)
}

function playTone(ctx: AudioContext, output: AudioNode, start: number, duration: number, from: number, to: number, volume: number) {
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

  oscillator.connect(gain).connect(output)
  oscillator.start(start)
  oscillator.stop(end)
}

function playSwitchClick(ctx: AudioContext, output: AudioNode, time: number) {
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = SWITCH_FILTER_HZ
  filter.connect(output)
  playClick(ctx, filter, time, SWITCH_VOLUME)
}

function playRatchet(ctx: AudioContext, output: AudioNode, start: number) {
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = GEAR_CLICK_FILTER_HZ
  filter.connect(output)

  let time = 0
  let gap = GEAR_FIRST_CLICK_GAP_S
  while (time < GEAR_DURATION_S) {
    playClick(ctx, filter, start + time, GEAR_CLICK_VOLUME * (1 - time / GEAR_DURATION_S))
    time += gap
    gap *= GEAR_CLICK_GAP_GROWTH
  }
}

function playWhirr(ctx: AudioContext, output: AudioNode, start: number) {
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

  oscillator.connect(filter).connect(gain).connect(output)
  oscillator.start(start)
  oscillator.stop(end)
}

export function playGearSound() {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  playRatchet(ctx, master, ctx.currentTime)
  playWhirr(ctx, master, ctx.currentTime)
}

export function playBulbOnSound() {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const start = ctx.currentTime
  playSwitchClick(ctx, master, start)
  for (const note of BULB_ON_NOTES) {
    playTone(ctx, master, start + note.delayS, BULB_NOTE_DURATION_S, note.frequencyHz, note.frequencyHz, BULB_NOTE_VOLUME)
  }
}

export function playBulbOffSound() {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const start = ctx.currentTime
  playSwitchClick(ctx, master, start)
  playTone(ctx, master, start + BULB_OFF_DELAY_S, BULB_OFF_DURATION_S, BULB_OFF_START_HZ, BULB_OFF_END_HZ, BULB_OFF_VOLUME)
}

export function playGreetingSound() {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const start = ctx.currentTime
  playTone(ctx, master, start, POP_DURATION_S, POP_START_HZ, POP_END_HZ, POP_VOLUME)
  playTone(ctx, master, start + CHIRP_DELAY_S, CHIRP_DURATION_S, CHIRP_START_HZ, CHIRP_END_HZ, CHIRP_VOLUME)
}

export function playStudyOrbitSound(direction: 1 | -1 = 1) {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const start = ctx.currentTime
  playWhoosh(ctx, master, start)

  const notes = direction === 1 ? STUDY_CHIME_NOTES_HZ : [...STUDY_CHIME_NOTES_HZ].reverse()
  notes.forEach((frequencyHz, index) => {
    const delayS = STUDY_CHIME_FIRST_DELAY_S + index * STUDY_CHIME_GAP_S
    playTone(ctx, master, start + delayS, STUDY_CHIME_DURATION_S, frequencyHz, frequencyHz, STUDY_CHIME_VOLUME)
  })
}

export function playPuzzleSound(delaysS: readonly number[]) {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const start = ctx.currentTime
  const notes = PUZZLE_NOTES_HZ.slice(-delaysS.length)
  notes.forEach((hz, index) => {
    const delay = delaysS[index]
    if (delay === undefined) return
    const duration = index === notes.length - 1 ? PUZZLE_FINISH_S : PUZZLE_NOTE_S
    playClick(ctx, master, start + delay, PUZZLE_CLICK_VOLUME)
    playTone(ctx, master, start + delay, duration, hz, hz, PUZZLE_NOTE_VOLUME)
  })

  return () => master.gain.setTargetAtTime(0, ctx.currentTime, PUZZLE_FADE_S)
}

export function playKaleidoscopeSound(joinS: number) {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const finish = ctx.currentTime + joinS
  if (joinS >= GLASS_GAP_S) {
    playTone(ctx, master, finish - GLASS_GAP_S, GLASS_NOTE_S, GLASS_LEAD_HZ, GLASS_LEAD_HZ, GLASS_VOLUME)
  }
  playTone(ctx, master, finish, GLASS_FINISH_S, GLASS_FINISH_HZ, GLASS_FINISH_HZ, GLASS_VOLUME)

  return () => master.gain.setTargetAtTime(0, ctx.currentTime, GLASS_FADE_S)
}

function playQuill(ctx: AudioContext, output: AudioNode, start: number) {
  whooshBuffer ??= createWhooshBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = QUILL_FILTER_HZ
  filter.connect(output)

  for (const { delayS, durationS } of QUILL_STROKES) {
    const time = start + delayS
    const source = ctx.createBufferSource()
    source.buffer = whooshBuffer
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(SILENCE, time)
    gain.gain.linearRampToValueAtTime(QUILL_VOLUME, time + durationS / 2)
    gain.gain.linearRampToValueAtTime(SILENCE, time + durationS)
    source.connect(gain).connect(filter)
    source.start(time)
    source.stop(time + durationS)
  }
}

export function playExplorerSound(item: keyof typeof EXPLORER_TONES, flightS: number) {
  const ctx = getContext()
  if (!ctx) return

  const master = createMaster(ctx)
  const now = ctx.currentTime
  const focus = now + flightS
  playTone(ctx, master, now, flightS, EXPLORER_FOCUS_HZ, EXPLORER_FOCUS_HZ * 2, EXPLORER_FOCUS_VOLUME)

  if (item === 'quill') playQuill(ctx, master, focus)
  for (const note of EXPLORER_TONES[item]) {
    const time = focus + note.delayS
    if (item === 'earth') playClick(ctx, master, time, CLAW_CLICK_VOLUME)
    playTone(ctx, master, time, note.durationS, note.fromHz, note.toHz, note.volume)
  }

  return () => master.gain.setTargetAtTime(0, ctx.currentTime, EXPLORER_FADE_S)
}
