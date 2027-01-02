let audioCtx: AudioContext | null = null
let masterFilter: BiquadFilterNode | null = null
let noiseBuffer: AudioBuffer | null = null
let enabled = true

export function setUiSoundsEnabled(flag: boolean): void {
  enabled = flag
}

function getEngine(): { ctx: AudioContext; out: AudioNode; noise: AudioBuffer | null } | null {
  if (!enabled || typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null

  if (!audioCtx) {
    try {
      audioCtx = new Ctor()
      const filter = audioCtx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 4600
      filter.Q.value = 0.5
      filter.connect(audioCtx.destination)
      masterFilter = filter

      const length = Math.floor(audioCtx.sampleRate * 0.04)
      const buf = audioCtx.createBuffer(1, length, audioCtx.sampleRate)
      const data = buf.getChannelData(0)
      let prev = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        prev = prev * 0.35 + white * 0.65
        data[i] = prev
      }
      noiseBuffer = buf
    } catch {
      return null
    }
  }

  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined)
  }

  return {
    ctx: audioCtx,
    out: masterFilter ?? audioCtx.destination,
    noise: noiseBuffer
  }
}

function playFilteredNoise(
  ctx: AudioContext,
  out: AudioNode,
  noise: AudioBuffer | null,
  now: number,
  freq: number,
  q: number,
  durationMs: number,
  peak: number
): void {
  if (!noise) return
  const src = ctx.createBufferSource()
  src.buffer = noise

  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.setValueAtTime(freq, now)
  bp.Q.setValueAtTime(q, now)

  const gain = ctx.createGain()
  const dur = durationMs / 1000
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.0015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

  src.connect(bp)
  bp.connect(gain)
  gain.connect(out)
  src.start(now)
  src.stop(now + dur + 0.01)
}

function playWoodBody(
  ctx: AudioContext,
  out: AudioNode,
  now: number,
  freqStart: number,
  freqEnd: number,
  durationMs: number,
  peak: number,
  cutoffHz: number
): void {
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freqStart, now)
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationMs / 1000)

  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(cutoffHz, now)
  lp.Q.setValueAtTime(0.7, now)

  const gain = ctx.createGain()
  const dur = durationMs / 1000
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

  osc.connect(lp)
  lp.connect(gain)
  gain.connect(out)
  osc.start(now)
  osc.stop(now + dur + 0.015)
}

function playRhodesNote(
  ctx: AudioContext,
  out: AudioNode,
  startAt: number,
  freq: number,
  durationMs: number,
  peak: number
): void {
  const dur = durationMs / 1000
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(2100, startAt)
  lp.Q.setValueAtTime(0.6, startAt)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, startAt)
  gain.gain.linearRampToValueAtTime(peak, startAt + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur)

  const oscSine = ctx.createOscillator()
  oscSine.type = 'sine'
  oscSine.frequency.setValueAtTime(freq, startAt)

  const oscTri = ctx.createOscillator()
  oscTri.type = 'triangle'
  oscTri.frequency.setValueAtTime(freq, startAt)

  const triGain = ctx.createGain()
  triGain.gain.setValueAtTime(0.32, startAt)

  oscSine.connect(lp)
  oscTri.connect(triGain)
  triGain.connect(lp)
  lp.connect(gain)
  gain.connect(out)

  oscSine.start(startAt)
  oscTri.start(startAt)
  oscSine.stop(startAt + dur + 0.03)
  oscTri.stop(startAt + dur + 0.03)
}

export function playClickSound(): void {
  const engine = getEngine()
  if (!engine) return
  try {
    const now = engine.ctx.currentTime
    playFilteredNoise(engine.ctx, engine.out, engine.noise, now, 1850, 2.2, 9, 0.028)
    playWoodBody(engine.ctx, engine.out, now, 195, 78, 34, 0.032, 900)
  } catch {
    // Silent fallback
  }
}

export function playToggleSound(nextState: boolean): void {
  const engine = getEngine()
  if (!engine) return
  try {
    const now = engine.ctx.currentTime
    if (nextState) {
      playFilteredNoise(engine.ctx, engine.out, engine.noise, now, 2150, 2.4, 7, 0.022)
      playWoodBody(engine.ctx, engine.out, now, 310, 470, 28, 0.022, 1200)
    } else {
      playFilteredNoise(engine.ctx, engine.out, engine.noise, now, 1350, 2.1, 7, 0.018)
      playWoodBody(engine.ctx, engine.out, now, 270, 160, 28, 0.018, 950)
    }
  } catch {
    // Silent fallback
  }
}

export function playSuccessSound(): void {
  const engine = getEngine()
  if (!engine) return
  try {
    const now = engine.ctx.currentTime
    playRhodesNote(engine.ctx, engine.out, now, 587.33, 230, 0.022)
    playRhodesNote(engine.ctx, engine.out, now + 0.085, 880, 260, 0.02)
  } catch {
    // Silent fallback
  }
}

export function playLaunchSound(): void {
  const engine = getEngine()
  if (!engine) return
  try {
    const now = engine.ctx.currentTime
    const freqs = [174.61, 261.63, 392.0, 440.0]

    const lp = engine.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(550, now)
    lp.frequency.exponentialRampToValueAtTime(2200, now + 0.24)
    lp.frequency.exponentialRampToValueAtTime(850, now + 0.56)
    lp.Q.setValueAtTime(0.8, now)
    lp.connect(engine.out)

    freqs.forEach((freq, i) => {
      const start = now + i * 0.018
      const osc = engine.ctx.createOscillator()
      osc.type = i === 0 ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(freq, start)

      const gain = engine.ctx.createGain()
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.linearRampToValueAtTime(0.026, start + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.56)

      osc.connect(gain)
      gain.connect(lp)
      osc.start(start)
      osc.stop(start + 0.6)
    })
  } catch {
    // Silent fallback
  }
}
