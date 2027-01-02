import {
  AMBIENT_BAR_MS,
  AMBIENT_PROGRESSIONS,
  clampBgmVolume,
  midiToHz,
  volumeToGain
} from './ambient-music-theory'

export type { AmbientProgression } from './ambient-music-theory'
export {
  AMBIENT_BAR_MS,
  AMBIENT_PROGRESSIONS,
  clampBgmVolume,
  midiToHz,
  volumeToGain
} from './ambient-music-theory'

export interface AmbientMusicState {
  enabled: boolean
  volume: number
  suspended: boolean
}

function createWarmReverbImpulse(ctx: AudioContext, seconds = 2.6, decay = 2.4): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = Math.floor(sampleRate * seconds)
  const impulse = ctx.createBuffer(2, length, sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch)
    let smooth = 0
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay)
      const white = Math.random() * 2 - 1
      smooth = smooth * 0.58 + white * 0.42
      channelData[i] = smooth * env * 0.55
    }
  }
  return impulse
}

export class AmbientMusicController {
  private ctx: AudioContext | null = null
  private voiceBus: GainNode | null = null
  private masterGain: GainNode | null = null
  private barTimer: number | null = null
  private suspendTimer: number | null = null

  private state: AmbientMusicState = {
    enabled: false,
    volume: 0.22,
    suspended: false
  }
  private unlocked = false
  private hidden = false
  private progIndex = 0
  private barIndex = 0

  private ensureGraph(): boolean {
    if (this.ctx && this.voiceBus && this.masterGain) return true
    if (typeof window === 'undefined') return false
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return false

    try {
      const ctx = new Ctor()
      const voiceBus = ctx.createGain()
      voiceBus.gain.value = 1

      // Dry path
      const dryGain = ctx.createGain()
      dryGain.gain.value = 0.72

      // Warm algorithmic reverb
      const convolver = ctx.createConvolver()
      convolver.buffer = createWarmReverbImpulse(ctx, 2.6, 2.4)
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.34

      // Gentle stereo ping-pong delay
      const delayL = ctx.createDelay(1.0)
      const delayR = ctx.createDelay(1.0)
      delayL.delayTime.value = 0.43
      delayR.delayTime.value = 0.645

      const delayFilterL = ctx.createBiquadFilter()
      const delayFilterR = ctx.createBiquadFilter()
      delayFilterL.type = 'lowpass'
      delayFilterR.type = 'lowpass'
      delayFilterL.frequency.value = 1500
      delayFilterR.frequency.value = 1500

      const fbL = ctx.createGain()
      const fbR = ctx.createGain()
      fbL.gain.value = 0.22
      fbR.gain.value = 0.22

      const delayWet = ctx.createGain()
      delayWet.gain.value = 0.24

      const merger = ctx.createChannelMerger(2)

      // Master tone shaping & gentle dynamics control
      const masterLp = ctx.createBiquadFilter()
      masterLp.type = 'lowpass'
      masterLp.frequency.value = 2500
      masterLp.Q.value = 0.6

      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -18
      compressor.knee.value = 16
      compressor.ratio.value = 3
      compressor.attack.value = 0.02
      compressor.release.value = 0.25

      const masterGain = ctx.createGain()
      masterGain.gain.value = 0.0001

      // Wire dry & reverb
      voiceBus.connect(dryGain)
      dryGain.connect(masterLp)

      voiceBus.connect(convolver)
      convolver.connect(wetGain)
      wetGain.connect(masterLp)

      // Wire ping-pong delay
      voiceBus.connect(delayL)
      delayL.connect(delayFilterL)
      delayFilterL.connect(fbL)
      fbL.connect(delayR)
      delayR.connect(delayFilterR)
      delayFilterR.connect(fbR)
      fbR.connect(delayL)

      delayFilterL.connect(merger, 0, 0)
      delayFilterR.connect(merger, 0, 1)
      merger.connect(delayWet)
      delayWet.connect(masterLp)

      masterLp.connect(compressor)
      compressor.connect(masterGain)
      masterGain.connect(ctx.destination)

      this.ctx = ctx
      this.voiceBus = voiceBus
      this.masterGain = masterGain
      return true
    } catch {
      return false
    }
  }

  private shouldPlay(): boolean {
    return this.state.enabled && !this.state.suspended && !this.hidden && this.state.volume > 0
  }

  setState(next: AmbientMusicState): void {
    this.state = {
      enabled: next.enabled,
      volume: clampBgmVolume(next.volume),
      suspended: next.suspended
    }
    this.reconcile()
  }

  unlock(): void {
    this.unlocked = true
    this.reconcile()
  }

  setHidden(flag: boolean): void {
    if (this.hidden === flag) return
    this.hidden = flag
    this.reconcile()
  }

  private reconcile(): void {
    if (!this.shouldPlay()) {
      this.fadeOutAndStop()
      return
    }
    if (!this.unlocked) return
    if (!this.ensureGraph() || !this.ctx || !this.masterGain) return

    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer)
      this.suspendTimer = null
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }

    const now = this.ctx.currentTime
    const target = Math.max(0.0001, volumeToGain(this.state.volume))
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now)
    this.masterGain.gain.linearRampToValueAtTime(target, now + (this.barTimer === null ? 1.6 : 0.25))

    if (this.barTimer === null) {
      this.triggerBar()
      this.barTimer = window.setInterval(() => {
        if (!this.shouldPlay()) {
          this.fadeOutAndStop()
          return
        }
        this.triggerBar()
      }, AMBIENT_BAR_MS)
    }
  }

  private fadeOutAndStop(): void {
    if (this.barTimer !== null) {
      window.clearInterval(this.barTimer)
      this.barTimer = null
    }
    if (!this.ctx || !this.masterGain) return
    try {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now)
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6)
      if (this.suspendTimer !== null) {
        window.clearTimeout(this.suspendTimer)
      }
      this.suspendTimer = window.setTimeout(() => {
        this.suspendTimer = null
        if (!this.shouldPlay() && this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => undefined)
        }
      }, 720)
    } catch {
      // Ignore teardown race
    }
  }

  private triggerBar(): void {
    if (!this.ctx || !this.voiceBus) return
    const ctx = this.ctx
    const bus = this.voiceBus
    const now = ctx.currentTime + 0.04
    const prog = AMBIENT_PROGRESSIONS[this.progIndex % AMBIENT_PROGRESSIONS.length]
    const chord = prog.chords[this.barIndex % prog.chords.length]
    const bassRoot = prog.bassRoots[this.barIndex % prog.bassRoots.length]

    // Warm Rhodes Mk I rolled chord
    chord.forEach((midi, idx) => {
      const stagger = idx * (0.022 + Math.random() * 0.012)
      const pan = chord.length > 1 ? -0.35 + (idx / (chord.length - 1)) * 0.7 : 0
      this.playRhodesVoice(ctx, bus, now + stagger, midiToHz(midi), 3.3, 0.085, pan)
    })

    // Soft sub-warmth pad (root + fifth)
    this.playPadVoice(ctx, bus, now, midiToHz(bassRoot), 'triangle', 0.068)
    this.playPadVoice(ctx, bus, now + 0.02, midiToHz(bassRoot + 7), 'sine', 0.042)

    // Sparse evolving upper melody notes (~55% of bars)
    if (Math.random() < 0.55 && prog.melodyPool.length > 0) {
      const pickNote = () => prog.melodyPool[Math.floor(Math.random() * prog.melodyPool.length)]
      const beatSec = AMBIENT_BAR_MS / 1000 / 4
      this.playRhodesVoice(
        ctx,
        bus,
        now + beatSec * 2.25,
        midiToHz(pickNote()),
        2.1,
        0.048,
        Math.random() * 0.8 - 0.4
      )
      if (Math.random() < 0.45) {
        this.playRhodesVoice(
          ctx,
          bus,
          now + beatSec * 3.25,
          midiToHz(pickNote()),
          2.0,
          0.036,
          Math.random() * 0.8 - 0.4
        )
      }
    }

    this.barIndex += 1
    if (this.barIndex >= prog.chords.length) {
      this.barIndex = 0
      this.progIndex = (this.progIndex + 1) % AMBIENT_PROGRESSIONS.length
    }
  }

  private playRhodesVoice(
    ctx: AudioContext,
    out: AudioNode,
    startAt: number,
    freq: number,
    durationSec: number,
    peak: number,
    panValue: number
  ): void {
    try {
      const carrier = ctx.createOscillator()
      carrier.type = 'sine'
      carrier.frequency.setValueAtTime(freq, startAt)

      // Subtle FM bell-tine attack
      const mod = ctx.createOscillator()
      mod.type = 'sine'
      mod.frequency.setValueAtTime(freq * 2, startAt)

      const modGain = ctx.createGain()
      modGain.gain.setValueAtTime(freq * 0.42, startAt)
      modGain.gain.exponentialRampToValueAtTime(0.01, startAt + 0.09)

      mod.connect(modGain)
      modGain.connect(carrier.frequency)

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(1750, startAt)
      lp.Q.setValueAtTime(0.6, startAt)

      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, startAt)
      gain.gain.linearRampToValueAtTime(peak, startAt + 0.018)
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec)

      carrier.connect(lp)
      lp.connect(gain)

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner()
        panner.pan.setValueAtTime(panValue, startAt)
        gain.connect(panner)
        panner.connect(out)
      } else {
        gain.connect(out)
      }

      carrier.start(startAt)
      mod.start(startAt)
      carrier.stop(startAt + durationSec + 0.08)
      mod.stop(startAt + 0.14)
    } catch {
      // Silent fallback
    }
  }

  private playPadVoice(
    ctx: AudioContext,
    out: AudioNode,
    startAt: number,
    freq: number,
    type: OscillatorType,
    peak: number
  ): void {
    try {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(freq, startAt)

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(420, startAt)
      lp.Q.setValueAtTime(0.5, startAt)

      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, startAt)
      gain.gain.linearRampToValueAtTime(peak, startAt + 1.3)
      gain.gain.setValueAtTime(peak, startAt + 2.9)
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 4.3)

      osc.connect(lp)
      lp.connect(gain)
      gain.connect(out)

      osc.start(startAt)
      osc.stop(startAt + 4.4)
    } catch {
      // Silent fallback
    }
  }

  dispose(): void {
    if (this.barTimer !== null) {
      window.clearInterval(this.barTimer)
      this.barTimer = null
    }
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer)
      this.suspendTimer = null
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined)
      this.ctx = null
      this.voiceBus = null
      this.masterGain = null
    }
  }
}

let singleton: AmbientMusicController | null = null

function getController(): AmbientMusicController {
  if (!singleton) {
    singleton = new AmbientMusicController()
  }
  return singleton
}

export function setAmbientMusicState(next: AmbientMusicState): void {
  getController().setState(next)
}

export function bindAmbientAutoUnlock(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined
  }
  const ctrl = getController()
  const handleUnlock = () => ctrl.unlock()
  const handleVisibility = () => ctrl.setHidden(document.hidden)

  window.addEventListener('pointerdown', handleUnlock, { passive: true })
  window.addEventListener('keydown', handleUnlock, { passive: true })
  document.addEventListener('visibilitychange', handleVisibility)
  ctrl.setHidden(document.hidden)

  return () => {
    window.removeEventListener('pointerdown', handleUnlock)
    window.removeEventListener('keydown', handleUnlock)
    document.removeEventListener('visibilitychange', handleVisibility)
  }
}

export function disposeAmbientMusic(): void {
  if (singleton) {
    singleton.dispose()
    singleton = null
  }
}
