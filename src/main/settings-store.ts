import fs from 'node:fs/promises'
import path from 'node:path'
import type { DetectedPlayer, LauncherSettings, UiLanguage } from '../shared/types'

export const DEFAULT_LAUNCHER_SETTINGS: LauncherSettings = {
  ramGb: 'auto',
  customMinecraftDir: '',
  customLauncherPath: '',
  staffTestMode: false,
  closeOnLaunch: false,
  uiSoundsEnabled: true,
  bgmEnabled: true,
  bgmVolume: 0.22,
  language: 'th',
  customJvmArgs: '',
  lastPackVersion: '',
  lastInstalledVersionId: '',
  manualPlayer: null
}

export function clampBgmVolume(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0.22
  return Math.round(Math.min(1, Math.max(0, raw)) * 100) / 100
}

export function sanitizeManualPlayer(raw: unknown): DetectedPlayer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const candidate = raw as { name?: unknown; uuid?: unknown; source?: unknown }
  if (typeof candidate.name !== 'string') return null
  const name = candidate.name.trim()
  if (!name) return null
  const uuid = typeof candidate.uuid === 'string' ? candidate.uuid.trim() : ''
  const source = candidate.source === 'offline' ? 'offline' : 'manual'
  return { name, uuid, source }
}

export async function loadSettings(filePath: string): Promise<LauncherSettings> {
  try {
    const raw = JSON.parse(await fs.readFile(filePath, 'utf8')) as Partial<LauncherSettings>
    const ramGb =
      raw.ramGb === 'auto' || (typeof raw.ramGb === 'number' && Number.isFinite(raw.ramGb))
        ? raw.ramGb
        : 'auto'
    const language: UiLanguage = raw.language === 'en' ? 'en' : 'th'

    return {
      ramGb,
      customMinecraftDir: typeof raw.customMinecraftDir === 'string' ? raw.customMinecraftDir : '',
      customLauncherPath: typeof raw.customLauncherPath === 'string' ? raw.customLauncherPath : '',
      staffTestMode: typeof raw.staffTestMode === 'boolean' ? raw.staffTestMode : false,
      closeOnLaunch: typeof raw.closeOnLaunch === 'boolean' ? raw.closeOnLaunch : false,
      uiSoundsEnabled: typeof raw.uiSoundsEnabled === 'boolean' ? raw.uiSoundsEnabled : true,
      bgmEnabled: typeof raw.bgmEnabled === 'boolean' ? raw.bgmEnabled : true,
      bgmVolume: clampBgmVolume(raw.bgmVolume),
      language,
      customJvmArgs: typeof raw.customJvmArgs === 'string' ? raw.customJvmArgs : '',
      lastPackVersion: typeof raw.lastPackVersion === 'string' ? raw.lastPackVersion : '',
      lastInstalledVersionId:
        typeof raw.lastInstalledVersionId === 'string' ? raw.lastInstalledVersionId : '',
      manualPlayer: sanitizeManualPlayer(raw.manualPlayer)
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
