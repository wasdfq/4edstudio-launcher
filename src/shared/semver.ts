export function normalizeVersion(v: string): string {
  return v.trim().replace(/^v/i, '')
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0)
  const pb = normalizeVersion(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da > db) return 1
    if (da < db) return -1
  }
  return 0
}

export interface ReleaseAssetLike {
  name?: string
  browser_download_url?: string
}

export function selectMacDmgAsset(
  assets: ReleaseAssetLike[] | undefined,
  arch: string
): ReleaseAssetLike | undefined {
  if (!Array.isArray(assets)) return undefined
  const preferredArch = arch === 'arm64' ? 'arm64' : 'x64'
  return (
    assets.find((a) => a.name?.endsWith('.dmg') && a.name.includes(preferredArch)) ??
    assets.find((a) => a.name?.endsWith('.dmg'))
  )
}
