import fs from 'node:fs/promises'
import path from 'node:path'
import zlib from 'node:zlib'
import type { InstalledModInfo, PathValidationStatus, ScreenshotInfo } from '../shared/types'
import { detectOfficialLauncherExecutable } from './launcher-opener'
import type { LauncherPaths } from './paths'

const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024
const MAX_MOD_ICON_BYTES = 512 * 1024
const MAX_METADATA_BYTES = 256 * 1024
const MAX_CACHE_ENTRIES = 500

export interface ModJarMeta {
  displayName?: string
  version?: string
  iconDataUrl?: string
}

interface ZipCentralEntry {
  name: string
  compressionMethod: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
}

const modMetaCache = new Map<string, ModJarMeta>()

function rememberCache(key: string, meta: ModJarMeta): void {
  if (modMetaCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = modMetaCache.keys().next().value
    if (oldest !== undefined) modMetaCache.delete(oldest)
  }
  modMetaCache.set(key, meta)
}

function detectImageMime(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png'
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  if (buf.length >= 6 && buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return 'image/gif'
  }
  return null
}

function normalizeZipPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+/, '').trim()
}

function pickIconFromObject(iconMap: Record<string, unknown>): string | null {
  const candidates: Array<{ size: number; path: string }> = []
  for (const [k, v] of Object.entries(iconMap)) {
    if (typeof v !== 'string' || !v.trim()) continue
    const sizeNum = Number.parseInt(k, 10)
    candidates.push({ size: Number.isFinite(sizeNum) ? sizeNum : 0, path: v.trim() })
  }
  if (candidates.length === 0) return null
  // Prefer crisp icons closest to 96px (64–128 ideal for 36px UI tile @ 2x DPI)
  candidates.sort((a, b) => {
    const scoreA = a.size > 0 ? Math.abs(a.size - 96) : 500
    const scoreB = b.size > 0 ? Math.abs(b.size - 96) : 500
    return scoreA - scoreB
  })
  return candidates[0].path
}

function parseTomlStringValue(text: string, key: string): string | undefined {
  const re = new RegExp(`^\\s*${key}\\s*=\\s*(?:"([^"\\r\\n]+)"|'([^'\\r\\n]+)')`, 'm')
  const match = re.exec(text)
  const val = (match?.[1] ?? match?.[2] ?? '').trim()
  if (!val || val.includes('${')) return undefined
  return val
}

async function readCentralDirectory(
  fh: fs.FileHandle,
  fileSize: number
): Promise<Map<string, ZipCentralEntry> | null> {
  const tailSize = Math.min(fileSize, 65557)
  if (tailSize < 22) return null

  const tailBuf = Buffer.allocUnsafe(tailSize)
  const { bytesRead } = await fh.read(tailBuf, 0, tailSize, fileSize - tailSize)
  const tail = tailBuf.subarray(0, bytesRead)

  // Locate End of Central Directory signature 0x06054b50 from the end
  let eocdPos = -1
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i
      break
    }
  }
  if (eocdPos < 0) return null

  const cdSize = tail.readUInt32LE(eocdPos + 12)
  const cdOffset = tail.readUInt32LE(eocdPos + 16)
  if (cdSize === 0 || cdSize > 8 * 1024 * 1024 || cdOffset + cdSize > fileSize) {
    return null
  }

  const cdBuf = Buffer.allocUnsafe(cdSize)
  const cdRead = await fh.read(cdBuf, 0, cdSize, cdOffset)
  const cd = cdBuf.subarray(0, cdRead.bytesRead)

  const entries = new Map<string, ZipCentralEntry>()
  let offset = 0
  while (offset + 46 <= cd.length) {
    if (cd.readUInt32LE(offset) !== 0x02014b50) break
    const compressionMethod = cd.readUInt16LE(offset + 10)
    const compressedSize = cd.readUInt32LE(offset + 20)
    const uncompressedSize = cd.readUInt32LE(offset + 24)
    const nameLen = cd.readUInt16LE(offset + 28)
    const extraLen = cd.readUInt16LE(offset + 30)
    const commentLen = cd.readUInt16LE(offset + 32)
    const localHeaderOffset = cd.readUInt32LE(offset + 42)
    if (offset + 46 + nameLen > cd.length) break

    const rawName = cd.subarray(offset + 46, offset + 46 + nameLen).toString('utf8')
    const norm = normalizeZipPath(rawName).toLowerCase()
    if (norm && !norm.endsWith('/')) {
      entries.set(norm, {
        name: rawName,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset
      })
    }

    offset += 46 + nameLen + extraLen + commentLen
  }

  return entries
}

async function extractZipEntry(
  fh: fs.FileHandle,
  entry: ZipCentralEntry,
  maxBytes: number
): Promise<Buffer | null> {
  if (entry.compressedSize > maxBytes * 2 || entry.uncompressedSize > maxBytes) {
    return null
  }
  if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
    return null
  }

  const lfhBuf = Buffer.allocUnsafe(30)
  const lfhRead = await fh.read(lfhBuf, 0, 30, entry.localHeaderOffset)
  if (lfhRead.bytesRead < 30 || lfhBuf.readUInt32LE(0) !== 0x04034b50) {
    return null
  }
  const nameLen = lfhBuf.readUInt16LE(26)
  const extraLen = lfhBuf.readUInt16LE(28)
  const dataOffset = entry.localHeaderOffset + 30 + nameLen + extraLen

  const compBuf = Buffer.allocUnsafe(entry.compressedSize)
  const dataRead = await fh.read(compBuf, 0, entry.compressedSize, dataOffset)
  const compressed = compBuf.subarray(0, dataRead.bytesRead)

  if (entry.compressionMethod === 0) {
    return compressed.length <= maxBytes ? compressed : null
  }

  const inflated = zlib.inflateRawSync(compressed, { maxOutputLength: maxBytes })
  return inflated
}

export async function readJarModMetadata(jarPath: string): Promise<ModJarMeta> {
  let fh: fs.FileHandle | null = null
  try {
    fh = await fs.open(jarPath, 'r')
    const stat = await fh.stat()
    if (stat.size <= 0) return {}

    const entries = await readCentralDirectory(fh, stat.size)
    if (!entries) return {}

    let displayName: string | undefined
    let version: string | undefined
    const iconCandidates: string[] = []

    // 1. Fabric metadata (fabric.mod.json)
    const fabricEntry = entries.get('fabric.mod.json')
    if (fabricEntry) {
      const buf = await extractZipEntry(fh, fabricEntry, MAX_METADATA_BYTES)
      if (buf) {
        try {
          const parsed = JSON.parse(buf.toString('utf8')) as {
            name?: unknown
            id?: unknown
            version?: unknown
            icon?: unknown
          }
          if (typeof parsed.name === 'string' && parsed.name.trim()) {
            displayName = parsed.name.trim()
          } else if (typeof parsed.id === 'string' && parsed.id.trim()) {
            displayName = parsed.id.trim()
          }
          if (typeof parsed.version === 'string' && parsed.version.trim()) {
            version = parsed.version.trim()
          }
          if (typeof parsed.icon === 'string' && parsed.icon.trim()) {
            iconCandidates.push(parsed.icon.trim())
          } else if (parsed.icon && typeof parsed.icon === 'object' && !Array.isArray(parsed.icon)) {
            const picked = pickIconFromObject(parsed.icon as Record<string, unknown>)
            if (picked) iconCandidates.push(picked)
          }
        } catch {
          // Ignore malformed JSON metadata
        }
      }
    }

    // 2. Quilt metadata (quilt.mod.json)
    if (!displayName || iconCandidates.length === 0) {
      const quiltEntry = entries.get('quilt.mod.json')
      if (quiltEntry) {
        const buf = await extractZipEntry(fh, quiltEntry, MAX_METADATA_BYTES)
        if (buf) {
          try {
            const parsed = JSON.parse(buf.toString('utf8')) as {
              quilt_loader?: {
                id?: unknown
                version?: unknown
                metadata?: { name?: unknown; icon?: unknown }
              }
            }
            const ql = parsed.quilt_loader
            if (!displayName && typeof ql?.metadata?.name === 'string' && ql.metadata.name.trim()) {
              displayName = ql.metadata.name.trim()
            } else if (!displayName && typeof ql?.id === 'string' && ql.id.trim()) {
              displayName = ql.id.trim()
            }
            if (!version && typeof ql?.version === 'string' && ql.version.trim()) {
              version = ql.version.trim()
            }
            const qIcon = ql?.metadata?.icon
            if (typeof qIcon === 'string' && qIcon.trim()) {
              iconCandidates.push(qIcon.trim())
            } else if (qIcon && typeof qIcon === 'object' && !Array.isArray(qIcon)) {
              const picked = pickIconFromObject(qIcon as Record<string, unknown>)
              if (picked) iconCandidates.push(picked)
            }
          } catch {
            // Ignore malformed JSON metadata
          }
        }
      }
    }

    // 3. NeoForge / Forge metadata (META-INF/neoforge.mods.toml or META-INF/mods.toml)
    if (!displayName || iconCandidates.length === 0) {
      const tomlEntry =
        entries.get('meta-inf/neoforge.mods.toml') ?? entries.get('meta-inf/mods.toml')
      if (tomlEntry) {
        const buf = await extractZipEntry(fh, tomlEntry, MAX_METADATA_BYTES)
        if (buf) {
          const text = buf.toString('utf8')
          if (!displayName) displayName = parseTomlStringValue(text, 'displayName')
          if (!version) version = parseTomlStringValue(text, 'version')
          const logoFile = parseTomlStringValue(text, 'logoFile')
          if (logoFile) iconCandidates.push(logoFile)
        }
      }
    }

    // Common root icon fallbacks
    iconCandidates.push('icon.png', 'logo.png', 'pack.png')

    let iconDataUrl: string | undefined
    const seenPaths = new Set<string>()
    for (const rawIcon of iconCandidates) {
      const norm = normalizeZipPath(rawIcon).toLowerCase()
      if (!norm || seenPaths.has(norm)) continue
      seenPaths.add(norm)
      const iconEntry = entries.get(norm)
      if (!iconEntry) continue
      const buf = await extractZipEntry(fh, iconEntry, MAX_MOD_ICON_BYTES)
      if (!buf || buf.length === 0) continue
      const mime = detectImageMime(buf)
      if (!mime) continue
      iconDataUrl = `data:${mime};base64,${buf.toString('base64')}`
      break
    }

    return {
      ...(displayName ? { displayName } : {}),
      ...(version ? { version } : {}),
      ...(iconDataUrl ? { iconDataUrl } : {})
    }
  } catch {
    return {}
  } finally {
    await fh?.close().catch(() => undefined)
  }
}

export async function listInstalledMods(gameDir: string): Promise<InstalledModInfo[]> {
  const modsDir = path.join(gameDir, 'mods')
  let entries
  try {
    entries = await fs.readdir(modsDir, { withFileTypes: true })
  } catch {
    return []
  }

  const jarEntries = entries.filter(
    (e) => e.isFile() && e.name.toLowerCase().endsWith('.jar')
  )
  const items = await Promise.all(
    jarEntries.map(async (entry) => {
      const full = path.join(modsDir, entry.name)
      const stat = await fs.stat(full)
      const cacheKey = `${full}:${stat.size}:${stat.mtimeMs}`
      let meta = modMetaCache.get(cacheKey)
      if (!meta) {
        meta = await readJarModMetadata(full)
        rememberCache(cacheKey, meta)
      }
      return {
        fileName: entry.name,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        ...(meta.displayName ? { displayName: meta.displayName } : {}),
        ...(meta.version ? { version: meta.version } : {}),
        ...(meta.iconDataUrl ? { iconDataUrl: meta.iconDataUrl } : {})
      }
    })
  )

  return items.sort((a, b) => a.fileName.localeCompare(b.fileName))
}

export async function listScreenshots(
  gameDir: string,
  limit = 18
): Promise<ScreenshotInfo[]> {
  const dir = path.join(gameDir, 'screenshots')
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }

  const pngEntries = entries.filter(
    (e) => e.isFile() && e.name.toLowerCase().endsWith('.png')
  )
  const withStats = await Promise.all(
    pngEntries.map(async (entry) => {
      const full = path.join(dir, entry.name)
      const stat = await fs.stat(full)
      return { name: entry.name, full, sizeBytes: stat.size, mtimeMs: stat.mtimeMs }
    })
  )

  withStats.sort((a, b) => b.mtimeMs - a.mtimeMs)
  const selected = withStats.filter((item) => item.sizeBytes <= MAX_SCREENSHOT_BYTES).slice(0, limit)

  const results: ScreenshotInfo[] = []
  for (const item of selected) {
    try {
      const buf = await fs.readFile(item.full)
      results.push({
        fileName: item.name,
        sizeBytes: item.sizeBytes,
        modifiedAt: new Date(item.mtimeMs).toISOString(),
        dataUrl: `data:image/png;base64,${buf.toString('base64')}`
      })
    } catch {
      // Skip unreadable file
    }
  }
  return results
}

export function assertSafeBasename(fileName: string): string {
  const clean = fileName.trim()
  if (
    !clean ||
    clean.includes('/') ||
    clean.includes('\\') ||
    clean.includes('..') ||
    clean.includes('\0')
  ) {
    throw new Error(`Invalid screenshot filename: ${fileName}`)
  }
  return clean
}

export async function validateLauncherPaths(
  paths: LauncherPaths,
  customLauncherPath?: string,
  platform: NodeJS.Platform = process.platform
): Promise<PathValidationStatus> {
  const dirExists = async (target: string) =>
    fs
      .stat(target)
      .then((s) => s.isDirectory())
      .catch(() => false)

  const [gameDirExists, minecraftDirValid, launcherTarget] = await Promise.all([
    dirExists(paths.gameDir),
    dirExists(paths.minecraftDir),
    detectOfficialLauncherExecutable(platform, customLauncherPath)
  ])

  let launcherDetail = 'ไม่พบโปรแกรม Minecraft Launcher'
  if (launcherTarget?.kind === 'exe') launcherDetail = launcherTarget.target
  else if (launcherTarget?.kind === 'mac-app') launcherDetail = launcherTarget.target
  else if (launcherTarget?.kind === 'uwp') launcherDetail = 'Microsoft Store Launcher (UWP)'

  return {
    gameDirExists,
    minecraftDirValid,
    launcherValid: Boolean(launcherTarget),
    launcherDetail
  }
}
