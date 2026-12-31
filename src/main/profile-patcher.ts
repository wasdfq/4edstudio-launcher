import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import type { DetectedPlayer, LinkUsernameResult } from '../shared/types'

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
  const mcDir = path.dirname(accountsJsonPath)
  const accountCandidates = [
    accountsJsonPath,
    path.join(mcDir, 'launcher_accounts_microsoft_store.json')
  ]

  for (const candidate of accountCandidates) {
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
      const orderedKeys =
        activeId && parsed.accounts[activeId]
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

  // Legacy Official Launcher authenticationDatabase fallback (displayName + profileId ONLY)
  try {
    const rawText = await fs.readFile(path.join(mcDir, 'launcher_profiles.json'), 'utf8')
    const parsed = JSON.parse(rawText) as {
      authenticationDatabase?: Record<
        string,
        { profiles?: Record<string, { displayName?: unknown }> }
      >
    }
    if (parsed && typeof parsed === 'object' && parsed.authenticationDatabase) {
      for (const entry of Object.values(parsed.authenticationDatabase)) {
        if (!entry || typeof entry !== 'object' || !entry.profiles) continue
        for (const [profileId, profile] of Object.entries(entry.profiles)) {
          if (
            profile &&
            typeof profile.displayName === 'string' &&
            profile.displayName.trim().length > 0
          ) {
            return {
              name: profile.displayName.trim(),
              uuid: profileId.trim()
            }
          }
        }
      }
    }
  } catch {
    // Ignore missing or unreadable launcher_profiles.json
  }

  // usercache.json fallback: pick newest valid expiresOn entry
  try {
    const rawText = await fs.readFile(path.join(mcDir, 'usercache.json'), 'utf8')
    const parsed = JSON.parse(rawText) as unknown
    if (Array.isArray(parsed)) {
      let best: { name: string; uuid: string; ts: number } | null = null
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue
        const rec = item as { name?: unknown; uuid?: unknown; expiresOn?: unknown }
        if (typeof rec.name !== 'string' || !rec.name.trim()) continue
        const ts = typeof rec.expiresOn === 'string' ? Date.parse(rec.expiresOn) : Number.NaN
        if (!Number.isFinite(ts)) continue
        if (!best || ts > best.ts) {
          best = {
            name: rec.name.trim(),
            uuid: typeof rec.uuid === 'string' ? rec.uuid.trim() : '',
            ts
          }
        }
      }
      if (best) {
        return { name: best.name, uuid: best.uuid }
      }
    }
  } catch {
    // Ignore missing or unreadable usercache.json
  }

  return null
}

export function formatDashedUuid(raw: string): string {
  const trimmed = raw.trim()
  const compact = trimmed.replace(/-/g, '')
  if (/^[0-9a-f]{32}$/i.test(compact)) {
    const lower = compact.toLowerCase()
    return `${lower.slice(0, 8)}-${lower.slice(8, 12)}-${lower.slice(12, 16)}-${lower.slice(16, 20)}-${lower.slice(20, 32)}`
  }
  return trimmed
}

export function offlineUuidForName(username: string): string {
  const bytes = Buffer.from(createHash('md5').update(`OfflinePlayer:${username.trim()}`).digest())
  bytes[6] = (bytes[6] & 0x0f) | 0x30
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
}

export function resolveEffectivePlayer(
  official: DetectedPlayer | null,
  manualPlayer: DetectedPlayer | null
): DetectedPlayer | null {
  if (manualPlayer?.name?.trim()) {
    return {
      name: manualPlayer.name.trim(),
      uuid: (manualPlayer.uuid ?? '').trim(),
      source: manualPlayer.source === 'offline' ? 'offline' : 'manual'
    }
  }
  if (official?.name?.trim()) {
    return {
      name: official.name.trim(),
      uuid: (official.uuid ?? '').trim(),
      source: 'official'
    }
  }
  return null
}

export async function resolveOrCreatePlayerProfile(
  username: string,
  fetchImpl: typeof fetch = fetch
): Promise<LinkUsernameResult> {
  const clean = username.trim()
  if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
    return {
      ok: false,
      error: 'ชื่อตัวละครต้องยาว 3–16 ตัวอักษร (ใช้ได้เฉพาะ A-Z, 0-9 และ _)'
    }
  }

  const official = await lookupOfficialMinecraftProfile(clean, fetchImpl)
  if (official.ok && official.player) {
    return {
      ok: true,
      player: {
        ...official.player,
        source: 'manual'
      }
    }
  }

  return {
    ok: true,
    player: {
      name: clean,
      uuid: offlineUuidForName(clean),
      source: 'offline'
    }
  }
}

export async function lookupOfficialMinecraftProfile(
  username: string,
  fetchImpl: typeof fetch = fetch
): Promise<LinkUsernameResult> {
  const clean = username.trim()
  if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
    return {
      ok: false,
      error: 'ชื่อตัวละคร Minecraft ต้องยาว 3–16 ตัวอักษร (ใช้ได้เฉพาะ A-Z, 0-9 และ _)'
    }
  }

  const encoded = encodeURIComponent(clean)
  const endpoints = [
    `https://api.mojang.com/users/profiles/minecraft/${encoded}`,
    `https://api.minecraftservices.com/minecraft/profile/lookup/name/${encoded}`
  ]

  let sawNotFound = false
  let sawNetworkOrServerError = false

  for (const url of endpoints) {
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000)
      })
      if (res.status === 200) {
        const data = (await res.json()) as { id?: unknown; name?: unknown }
        if (typeof data.id === 'string' && typeof data.name === 'string' && data.name.trim()) {
          return {
            ok: true,
            player: {
              name: data.name.trim(),
              uuid: formatDashedUuid(data.id),
              source: 'manual'
            }
          }
        }
        sawNetworkOrServerError = true
      } else if (res.status === 204 || res.status === 404) {
        sawNotFound = true
      } else {
        sawNetworkOrServerError = true
      }
    } catch {
      sawNetworkOrServerError = true
    }
  }

  if (sawNotFound && !sawNetworkOrServerError) {
    return {
      ok: false,
      error: `ไม่พบบัญชี Minecraft แท้ชื่อ "${clean}" กรุณาตรวจสอบตัวสะกด`
    }
  }

  return {
    ok: false,
    error: 'ไม่สามารถเชื่อมต่อ Mojang API ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'
  }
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
