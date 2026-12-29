import fs from 'node:fs/promises'
import path from 'node:path'
import type { InstalledModInfo, PathValidationStatus, ScreenshotInfo } from '../shared/types'
import { detectOfficialLauncherExecutable } from './launcher-opener'
import type { LauncherPaths } from './paths'

const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024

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
      return {
        fileName: entry.name,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString()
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
