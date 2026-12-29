import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import type { DetectedPlayer } from '../shared/types'

const execFileAsync = promisify(execFile)

export const PROFILE_KEY = 'project_4edstudio'

export type CommandRunner = (
  cmd: string,
  args: string[]
) => Promise<{ stdout: string; stderr: string; exitCode: number }>

const defaultCommandRunner: CommandRunner = async (cmd, args) => {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      windowsHide: true,
      timeout: 8000
    })
    return { stdout, stderr, exitCode: 0 }
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number | string }
    return {
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? '',
      exitCode: typeof e.code === 'number' ? e.code : 1
    }
  }
}

export interface UpsertProfileOptions {
  name: string
  versionId: string
  gameDir: string
  javaDir?: string
  javaArgs: string
  iconDataUri: string
  now?: Date
}

interface ProfilesFileShape {
  profiles?: Record<string, Record<string, unknown>>
  settings?: Record<string, unknown>
  version?: number
  [key: string]: unknown
}

export async function upsertMinecraftProfile(
  profilesJsonPath: string,
  opts: UpsertProfileOptions
): Promise<void> {
  const dir = path.dirname(profilesJsonPath)
  await fs.mkdir(dir, { recursive: true })

  let data: ProfilesFileShape = {
    profiles: {},
    settings: {
      crashAssistance: true,
      enableAdvanced: false,
      enableAnalytics: false,
      enableHistorical: false,
      enableReleases: true,
      enableSnapshots: false,
      keepLauncherOpen: false,
      profileSorting: 'ByLastPlayed',
      showGameLog: false,
      showMenu: false,
      soundOn: false
    },
    version: 3
  }

  let existed = false
  try {
    const rawText = await fs.readFile(profilesJsonPath, 'utf8')
    existed = true
    try {
      const parsed = JSON.parse(rawText) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as ProfilesFileShape
      } else {
        throw new Error('launcher_profiles.json root is not an object')
      }
    } catch {
      // Corrupt JSON — keep safe copy and rebuild clean structure
      await fs.copyFile(profilesJsonPath, `${profilesJsonPath}.corrupt.bak`)
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err
    }
  }

  if (!data.profiles || typeof data.profiles !== 'object' || Array.isArray(data.profiles)) {
    data.profiles = {}
  }

  const nowIso = (opts.now ?? new Date()).toISOString()
  const existingProfile = data.profiles[PROFILE_KEY] ?? {}

  const updatedProfile: Record<string, unknown> = {
    ...existingProfile,
    name: opts.name,
    type: 'custom',
    created:
      typeof existingProfile.created === 'string' && existingProfile.created.length > 0
        ? existingProfile.created
        : nowIso,
    lastUsed: nowIso,
    lastVersionId: opts.versionId,
    gameDir: opts.gameDir,
    javaArgs: opts.javaArgs,
    icon: opts.iconDataUri
  }

  if (opts.javaDir && opts.javaDir.trim().length > 0) {
    updatedProfile.javaDir = opts.javaDir
  }

  data.profiles[PROFILE_KEY] = updatedProfile

  if (typeof data.version !== 'number') {
    data.version = 3
  }

  if (existed) {
    await fs.copyFile(profilesJsonPath, `${profilesJsonPath}.bak`)
  }

  const tmpPath = `${profilesJsonPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8')
  await fs.rename(tmpPath, profilesJsonPath)
}

/**
 * STRICTLY READ-ONLY: Extracts ONLY active Minecraft display name & UUID
 * for UI badge and staff maintenance allowlist. Never reads or exposes auth tokens.
 */
export async function detectActivePlayerName(
  accountsJsonPath: string
): Promise<DetectedPlayer | null> {
  const candidates = [
    accountsJsonPath,
    path.join(path.dirname(accountsJsonPath), 'launcher_accounts_microsoft_store.json')
  ]

  for (const candidate of candidates) {
    try {
      const rawText = await fs.readFile(candidate, 'utf8')
      const parsed = JSON.parse(rawText) as {
        accounts?: Record<string, { minecraftProfile?: { name?: unknown; id?: unknown } }>
        activeAccountLocalId?: unknown
      }

      if (!parsed || typeof parsed !== 'object' || !parsed.accounts) {
        continue
      }

      const activeId =
        typeof parsed.activeAccountLocalId === 'string' ? parsed.activeAccountLocalId : ''
      const orderedKeys = activeId && parsed.accounts[activeId]
        ? [activeId, ...Object.keys(parsed.accounts).filter((k) => k !== activeId)]
        : Object.keys(parsed.accounts)

      for (const key of orderedKeys) {
        const profile = parsed.accounts[key]?.minecraftProfile
        if (profile && typeof profile.name === 'string' && profile.name.trim().length > 0) {
          return {
            name: profile.name.trim(),
            uuid: typeof profile.id === 'string' ? profile.id.trim() : ''
          }
        }
      }
    } catch {
      // Try next accounts file candidate
    }
  }

  return null
}

export async function isOfficialLauncherRunning(
  platform: NodeJS.Platform = process.platform,
  runner: CommandRunner = defaultCommandRunner
): Promise<boolean> {
  if (platform === 'win32') {
    const res = await runner('tasklist', ['/FO', 'CSV', '/NH'])
    const lines = res.stdout.split(/\r?\n/)
    for (const line of lines) {
      const match = /^"([^"]+)"/.exec(line.trim())
      if (!match) continue
      const proc = match[1].toLowerCase()
      if (proc === 'minecraftlauncher.exe' || proc === 'minecraft.exe') {
        return true
      }
    }
    return false
  }

  if (platform === 'darwin') {
    const res = await runner('pgrep', ['-f', 'Minecraft.app/Contents/MacOS'])
    return res.exitCode === 0 && res.stdout.trim().length > 0
  }

  return false
}

export async function closeOfficialLauncher(
  platform: NodeJS.Platform = process.platform,
  runner: CommandRunner = defaultCommandRunner
): Promise<boolean> {
  if (platform === 'win32') {
    // Only close Official Minecraft Launcher binaries — never kill javaw.exe/java.exe
    await runner('taskkill', ['/IM', 'MinecraftLauncher.exe', '/F'])
    await runner('taskkill', ['/IM', 'Minecraft.exe', '/F'])
    return !(await isOfficialLauncherRunning(platform, runner))
  }

  if (platform === 'darwin') {
    await runner('pkill', ['-f', 'Minecraft.app/Contents/MacOS'])
    for (let i = 0; i < 6; i += 1) {
      if (!(await isOfficialLauncherRunning(platform, runner))) return true
      await new Promise((r) => setTimeout(r, 250))
    }
    return !(await isOfficialLauncherRunning(platform, runner))
  }

  return true
}
