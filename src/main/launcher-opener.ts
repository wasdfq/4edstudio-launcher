import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export interface DetectedLauncherTarget {
  kind: 'exe' | 'uwp' | 'mac-app'
  target: string
}

export interface LauncherOpenerDeps {
  exists?: (target: string) => Promise<boolean>
  getStorePackageFamilyName?: () => Promise<string | null>
}

const DEFAULT_STORE_FAMILY_NAME = 'Microsoft.4297127D64EC6_8wekyb3d8bbwe'
const XBOX_GAMES_EXE = 'C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe'

async function defaultExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

async function defaultGetStorePackageFamilyName(): Promise<string | null> {
  if (process.platform !== 'win32') return ''
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "(Get-AppxPackage -Name 'Microsoft.4297127D64EC6' -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty PackageFamilyName)"
      ],
      { windowsHide: true, timeout: 4000 }
    )
    return stdout.trim()
  } catch {
    return null
  }
}

export async function detectOfficialLauncherExecutable(
  platform: NodeJS.Platform = process.platform,
  customPath?: string,
  deps?: LauncherOpenerDeps
): Promise<DetectedLauncherTarget | null> {
  const exists = deps?.exists ?? defaultExists
  const getStorePackageFamilyName =
    deps?.getStorePackageFamilyName ?? defaultGetStorePackageFamilyName

  if (customPath && customPath.trim()) {
    const resolved = path.resolve(customPath.trim())
    if (await exists(resolved)) {
      if (platform === 'darwin' && resolved.endsWith('.app')) {
        return { kind: 'mac-app', target: resolved }
      }
      return { kind: 'exe', target: resolved }
    }
  }

  if (platform === 'win32') {
    const standaloneCandidates = [
      path.join(
        process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
        'Minecraft Launcher',
        'MinecraftLauncher.exe'
      ),
      path.join(
        process.env.ProgramFiles || 'C:\\Program Files',
        'Minecraft Launcher',
        'MinecraftLauncher.exe'
      )
    ]

    for (const candidate of standaloneCandidates) {
      if (candidate && (await exists(candidate))) {
        return { kind: 'exe', target: candidate }
      }
    }

    const windowsAppsExe = path.join(
      process.env.LOCALAPPDATA || '',
      'Microsoft',
      'WindowsApps',
      'Minecraft.exe'
    )
    if (process.env.LOCALAPPDATA && (await exists(windowsAppsExe))) {
      return {
        kind: 'uwp',
        target: `shell:AppsFolder\\${DEFAULT_STORE_FAMILY_NAME}!Minecraft`
      }
    }

    const family = await getStorePackageFamilyName()
    if (family && family.length > 0) {
      return { kind: 'uwp', target: `shell:AppsFolder\\${family}!Minecraft` }
    }
    if (family === null && (await exists(XBOX_GAMES_EXE))) {
      return { kind: 'exe', target: XBOX_GAMES_EXE }
    }

    // Confirmed Store Appx is not registered — do not pick orphaned XboxGames binary or lie about UWP
    return null
  }

  if (platform === 'darwin') {
    const appCandidates = [
      '/Applications/Minecraft.app',
      path.join(os.homedir(), 'Applications', 'Minecraft.app')
    ]
    for (const appPath of appCandidates) {
      if (await exists(appPath)) {
        return { kind: 'mac-app', target: appPath }
      }
    }
    return null
  }

  return null
}

function spawnDetached(
  command: string,
  args: string[],
  opts?: { hideWindow?: boolean; checkQuickExitMs?: number }
): Promise<void> {
  const hideWindow = opts?.hideWindow ?? false
  const checkQuickExitMs = opts?.checkQuickExitMs ?? 0

  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      fn()
    }

    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: hideWindow
    })

    child.once('error', (err) => {
      finish(() => reject(err))
    })

    child.once('spawn', () => {
      if (checkQuickExitMs <= 0) {
        child.unref()
        finish(resolve)
        return
      }

      const timer = setTimeout(() => {
        child.removeListener('exit', onQuickExit)
        child.unref()
        finish(resolve)
      }, checkQuickExitMs)

      const onQuickExit = (code: number | null) => {
        clearTimeout(timer)
        if (typeof code === 'number' && code !== 0) {
          finish(() => reject(new Error(`โปรแกรมปิดตัวลงทันที (exit code ${code})`)))
          return
        }
        finish(resolve)
      }

      child.once('exit', onQuickExit)
    })
  })
}

export async function openOfficialLauncher(
  platform: NodeJS.Platform = process.platform,
  customPath?: string,
  deps?: LauncherOpenerDeps
): Promise<{ launched: boolean; method: string; error?: string }> {
  const target = await detectOfficialLauncherExecutable(platform, customPath, deps)
  if (!target) {
    return {
      launched: false,
      method: 'none',
      error:
        platform === 'darwin'
          ? 'ไม่พบ Minecraft.app ในโฟลเดอร์ Applications กรุณาติดตั้ง Minecraft Launcher ของแท้หรือเลือกตำแหน่งไฟล์ใน Settings'
          : 'ไม่พบ Minecraft Launcher ของแท้ในเครื่อง กรุณาติดตั้งจาก minecraft.net/download หรือเลือกไฟล์โปรแกรมในหน้าตั้งค่า'
    }
  }

  const getStorePackageFamilyName =
    deps?.getStorePackageFamilyName ?? defaultGetStorePackageFamilyName

  try {
    if (target.kind === 'mac-app') {
      await spawnDetached('open', [target.target], { hideWindow: false })
      return { launched: true, method: 'mac-app' }
    }

    if (target.kind === 'uwp') {
      await spawnDetached('explorer.exe', [target.target], { hideWindow: false })
      return { launched: true, method: 'uwp-store' }
    }

    try {
      await spawnDetached(target.target, [], { hideWindow: false, checkQuickExitMs: 450 })
      return { launched: true, method: 'exe' }
    } catch (spawnErr) {
      if (platform === 'win32') {
        const family = await getStorePackageFamilyName()
        if (family && family.length > 0) {
          await spawnDetached('explorer.exe', [`shell:AppsFolder\\${family}!Minecraft`], {
            hideWindow: false
          })
          return { launched: true, method: 'uwp-store-fallback' }
        }
      }
      throw spawnErr
    }
  } catch (err) {
    return {
      launched: false,
      method: target.kind,
      error: `ไม่สามารถเปิด Minecraft Launcher ได้: ${(err as Error).message}`
    }
  }
}
