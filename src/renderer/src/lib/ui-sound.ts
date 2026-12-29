let audioCtx: AudioContext | null = null
let enabled = true

export function setUiSoundsEnabled(flag: boolean): void {
  enabled = flag
}

function getContext(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) {
    try {
      audioCtx = new Ctor()
    } catch {
      return null
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined)
  }
  return audioCtx
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationMs: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
): void {
  const ctx = getContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freqStart, now)
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationMs / 1000)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationMs / 1000 + 0.02)
  } catch {
    // Silent fallback
  }
}

export function playHoverSound(): void {
  playTone(640, 720, 38, 0.012, 'triangle')
}

export function playClickSound(): void {
  playTone(520, 340, 55, 0.026, 'sine')
}

export function playLaunchSound(): void {
  playTone(260, 580, 190, 0.04, 'triangle')
  window.setTimeout(() => playTone(520, 880, 220, 0.028, 'sine'), 65)
}

export function playSuccessSound(): void {
  playTone(523.25, 659.25, 110, 0.025, 'sine')
  window.setTimeout(() => playTone(659.25, 783.99, 140, 0.022, 'sine'), 85)
}
