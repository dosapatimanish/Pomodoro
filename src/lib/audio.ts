import type { SoundKind } from './types'

let ctx: AudioContext | null = null
const buffers = new Map<string, AudioBuffer>()
let current: { kind: SoundKind; gain: GainNode; stop: () => void } | null = null

function context() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!C) return null
    ctx = new C()
  }
  return ctx
}

/** Call from a user gesture. */
export function unlockAudio() {
  const c = context()
  if (c && c.state === 'suspended') void c.resume()
}

function noise(c: AudioContext, kind: 'white' | 'pink' | 'brown') {
  const hit = buffers.get(kind)
  if (hit) return hit
  const len = c.sampleRate * 6
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'white') d[i] = w * 0.5
    else if (kind === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856
      b4 = 0.55 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    } else {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    }
  }
  // Short crossfade so the loop point does not click.
  const fade = Math.floor(c.sampleRate * 0.05)
  for (let i = 0; i < fade; i++) d[len - fade + i] = d[len - fade + i] * (1 - i / fade) + d[i] * (i / fade)
  buffers.set(kind, buf)
  return buf
}

function lfo(c: AudioContext, hz: number, depth: number, target: AudioParam, extra: { stop(): void }[]) {
  const o = c.createOscillator()
  o.frequency.value = hz
  const g = c.createGain()
  g.gain.value = depth
  o.connect(g).connect(target)
  o.start()
  extra.push(o)
}

function filter(c: AudioContext, type: BiquadFilterType, freq: number, q = 0.7) {
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  return f
}

function build(c: AudioContext, kind: Exclude<SoundKind, 'off'>, out: AudioNode) {
  const src = c.createBufferSource()
  src.loop = true
  const extra: { stop(): void }[] = []
  const amp = (v: number) => {
    const g = c.createGain()
    g.gain.value = v
    return g
  }
  if (kind === 'rain') {
    src.buffer = noise(c, 'white')
    const flutter = amp(0.85)
    lfo(c, 0.23, 0.12, flutter.gain, extra)
    src.connect(filter(c, 'highpass', 900)).connect(filter(c, 'lowpass', 7500)).connect(flutter).connect(out)
  } else if (kind === 'ocean') {
    src.buffer = noise(c, 'brown')
    const swell = amp(0.55)
    lfo(c, 0.09, 0.4, swell.gain, extra)
    const lp = filter(c, 'lowpass', 900)
    lfo(c, 0.09, 500, lp.frequency, extra)
    src.connect(lp).connect(swell).connect(out)
  } else if (kind === 'wind') {
    src.buffer = noise(c, 'pink')
    const bp = filter(c, 'bandpass', 500, 0.8)
    lfo(c, 0.13, 250, bp.frequency, extra)
    const gust = amp(1.1)
    lfo(c, 0.17, 0.45, gust.gain, extra)
    src.connect(bp).connect(gust).connect(out)
  } else if (kind === 'stream') {
    src.buffer = noise(c, 'white')
    const bp = filter(c, 'bandpass', 1800, 0.6)
    lfo(c, 0.7, 350, bp.frequency, extra)
    const babble = amp(0.9)
    lfo(c, 3.1, 0.12, babble.gain, extra)
    src.connect(filter(c, 'highpass', 500)).connect(bp).connect(babble).connect(out)
  } else if (kind === 'fan') {
    src.buffer = noise(c, 'brown')
    const hum = c.createOscillator()
    hum.frequency.value = 118
    hum.connect(amp(0.03)).connect(out)
    hum.start()
    extra.push(hum)
    src.connect(filter(c, 'lowpass', 700)).connect(out)
  } else {
    src.buffer = noise(c, kind)
    src.connect(out)
  }
  src.start()
  return () => {
    src.stop()
    extra.forEach((e) => e.stop())
  }
}

const FADE = 0.8

/** Plays `kind` at `volume`, or fades out when kind is null/off. */
export function setFocusSound(kind: SoundKind | null, volume: number) {
  const c = context()
  if (!c) return
  const want = kind && kind !== 'off' ? kind : null
  if (current && current.kind === want) {
    current.gain.gain.setTargetAtTime(volume, c.currentTime, 0.1)
    return
  }
  if (current) {
    const old = current
    old.gain.gain.cancelScheduledValues(c.currentTime)
    old.gain.gain.setValueAtTime(old.gain.gain.value, c.currentTime)
    old.gain.gain.linearRampToValueAtTime(0, c.currentTime + FADE)
    window.setTimeout(old.stop, FADE * 1000 + 100)
    current = null
  }
  if (want) {
    const gain = c.createGain()
    gain.gain.value = 0
    gain.connect(c.destination)
    const stop = build(c, want, gain)
    gain.gain.linearRampToValueAtTime(volume, c.currentTime + FADE)
    current = { kind: want, gain, stop }
  }
}

export function playChime(volume: number) {
  const c = context()
  if (!c || volume <= 0) return
  if (c.state === 'suspended') void c.resume()
  const t = c.currentTime
  ;[[880, 0], [1318.5, 0.18], [1760, 0.36]].forEach(([f, d]) => {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.value = f
    g.gain.setValueAtTime(0, t + d)
    g.gain.linearRampToValueAtTime(volume * 0.4, t + d + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.6)
    o.connect(g).connect(c.destination)
    o.start(t + d)
    o.stop(t + d + 1.7)
  })
}
