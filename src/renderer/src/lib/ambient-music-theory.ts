export interface AmbientProgression {
  name: string
  chords: readonly (readonly number[])[]
  bassRoots: readonly number[]
  melodyPool: readonly number[]
}

export const AMBIENT_BAR_MS = 3750

export const AMBIENT_PROGRESSIONS: readonly AmbientProgression[] = [
  {
    name: 'Late Night',
    // Fmaj9 -> Em7 -> Dm9 -> Cmaj9
    chords: [
      [53, 57, 60, 64, 67],
      [52, 55, 59, 62, 67],
      [50, 53, 57, 60, 64],
      [48, 52, 55, 59, 62]
    ],
    bassRoots: [41, 40, 38, 36],
    melodyPool: [72, 74, 76, 79, 81, 84]
  },
  {
    name: 'Quiet Rain',
    // Bbmaj7 -> Am7 -> Gm9 -> C9sus4
    chords: [
      [58, 62, 65, 69],
      [57, 60, 64, 67],
      [55, 58, 62, 65, 69],
      [48, 55, 58, 62, 65]
    ],
    bassRoots: [46, 45, 43, 36],
    melodyPool: [69, 72, 74, 77, 79, 81]
  },
  {
    name: 'After Hours',
    // Dm9 -> Fmaj7 -> Cmaj9 -> Am9
    chords: [
      [50, 53, 57, 60, 64],
      [53, 57, 60, 64],
      [48, 52, 55, 59, 62],
      [57, 60, 64, 67, 71]
    ],
    bassRoots: [38, 41, 36, 45],
    melodyPool: [71, 72, 74, 76, 79, 83]
  }
]

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export function clampBgmVolume(vol: number): number {
  if (typeof vol !== 'number' || !Number.isFinite(vol)) return 0.22
  return Math.round(Math.min(1, Math.max(0, vol)) * 100) / 100
}

export function volumeToGain(vol: number): number {
  const clamped = clampBgmVolume(vol)
  if (clamped <= 0) return 0
  return Math.pow(clamped, 1.35) * 0.38
}
