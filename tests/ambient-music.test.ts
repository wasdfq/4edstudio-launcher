import { describe, expect, it } from 'vitest'
import {
  AMBIENT_PROGRESSIONS,
  clampBgmVolume,
  midiToHz,
  volumeToGain
} from '../src/renderer/src/lib/ambient-music-theory'

describe('ambient-music utilities', () => {
  it('converts MIDI note numbers to standard concert pitch Hz', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 4)
    expect(midiToHz(60)).toBeCloseTo(261.6256, 3)
  })

  it('clamps and rounds BGM volume safely', () => {
    expect(clampBgmVolume(-1)).toBe(0)
    expect(clampBgmVolume(2)).toBe(1)
    expect(clampBgmVolume(Number.NaN)).toBe(0.22)
    expect(clampBgmVolume(0.226)).toBe(0.23)
  })

  it('maps volume to a gentle monotonic gain curve', () => {
    expect(volumeToGain(0)).toBe(0)
    const defaultGain = volumeToGain(0.22)
    expect(defaultGain).toBeGreaterThan(0)
    expect(defaultGain).toBeLessThan(0.08)
    expect(volumeToGain(0.5)).toBeGreaterThan(defaultGain)
    expect(volumeToGain(1)).toBeLessThanOrEqual(0.4)
  })

  it('defines valid chill chord progressions and melody pools', () => {
    expect(AMBIENT_PROGRESSIONS).toHaveLength(3)
    for (const prog of AMBIENT_PROGRESSIONS) {
      expect(prog.chords).toHaveLength(4)
      expect(prog.bassRoots).toHaveLength(4)
      expect(prog.melodyPool.length).toBeGreaterThan(0)
      for (const chord of prog.chords) {
        expect(chord.length).toBeGreaterThanOrEqual(3)
        for (const midi of chord) {
          expect(midi).toBeGreaterThanOrEqual(36)
          expect(midi).toBeLessThanOrEqual(96)
        }
      }
      for (const midi of prog.melodyPool) {
        expect(midi).toBeGreaterThanOrEqual(60)
        expect(midi).toBeLessThanOrEqual(96)
      }
    }
  })
})
