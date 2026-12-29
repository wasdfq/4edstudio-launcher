import fs from 'node:fs/promises'
import path from 'node:path'
import type { LauncherSettings } from '../shared/types'

export const DEFAULT_LAUNCHER_SETTINGS: LauncherSettings = {
  ramGb: 'auto',
  customMinecraftDir: '',
  customLauncherPath: '',
  staffTestMode: false,
  lastPackVersion: '',
  lastInstalledVersionId: ''
}

export async function loadSettings(filePath: string): Promise<LauncherSettings> {
  try {
    const raw = JSON.parse(await fs.readFile(filePath, 'utf8')) as Partial<LauncherSettings>
    const ramGb =
      raw.ramGb === 'auto' || (typeof raw.ramGb === 'number' && Number.isFinite(raw.ramGb))
        ? raw.ramGb
        : 'auto'

    return {
      ramGb,
      customMinecraftDir: typeof raw.customMinecraftDir === 'string' ? raw.customMinecraftDir : '',
      customLauncherPath: typeof raw.customLauncherPath === 'string' ? raw.customLauncherPath : '',
      staffTestMode: typeof raw.staffTestMode === 'boolean' ? raw.staffTestMode : false,
      lastPackVersion: typeof raw.lastPackVersion === 'string' ? raw.lastPackVersion : '',
      lastInstalledVersionId:
        typeof raw.lastInstalledVersionId === 'string' ? raw.lastInstalledVersionId : ''
    }
  } catch {
    return { ...DEFAULT_LAUNCHER_SETTINGS }
  }
}

export async function saveSettings(
  filePath: string,
  settings: LauncherSettings
): Promise<LauncherSettings> {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  await fs.writeFile(tmpPath, JSON.stringify(settings, null, 2), 'utf8')
  await fs.rename(tmpPath, filePath)
  return settings
}
