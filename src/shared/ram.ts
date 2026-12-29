const GIB = 1024 * 1024 * 1024

export function calculateRecommendedRamGb(totalSystemBytes: number): number {
  if (!Number.isFinite(totalSystemBytes) || totalSystemBytes <= 0) {
    return 4
  }

  const totalGb = totalSystemBytes / GIB

  let target: number
  if (totalGb <= 6) {
    target = 2
  } else if (totalGb <= 10) {
    target = 4
  } else if (totalGb <= 20) {
    target = 6
  } else {
    target = 8
  }

  // Always reserve headroom for Windows/macOS when machine has >= 8 GB
  const maxSafe = totalGb >= 8 ? Math.floor(totalGb - 4) : Math.max(2, Math.floor(totalGb - 2))
  return Math.max(2, Math.min(16, Math.min(target, maxSafe)))
}

export function clampRamGb(ramGb: number, totalSystemBytes: number): number {
  const totalGb = Math.max(4, Math.floor(totalSystemBytes / GIB))
  const maxAllowed = Math.max(2, Math.min(16, totalGb - 2))
  if (!Number.isFinite(ramGb)) {
    return calculateRecommendedRamGb(totalSystemBytes)
  }
  return Math.max(2, Math.min(maxAllowed, Math.round(ramGb)))
}

export function buildJavaArgs(ramGb: number): string {
  const safeMax = Math.max(2, Math.min(16, Math.round(ramGb)))
  const safeMin = Math.min(2, safeMax)
  return [
    `-Xmx${safeMax}G`,
    `-Xms${safeMin}G`,
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+UseG1GC',
    '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=20',
    '-XX:MaxGCPauseMillis=50',
    '-XX:G1HeapRegionSize=32M'
  ].join(' ')
}
