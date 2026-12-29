import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export interface DetectedLauncherTarget {
  kind: 'exe' | 'uwp' | 'mac-app'
  target: string
}

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

export async function detectOfficialLauncherExecutable(
  platform: NodeJS.Platform = process.platform,
  customPath?: string
): Promise<DetectedLauncherTarget | null> {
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
    const candidates = [
      'C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe',
      path.join(
        process.env.LOCALAPPDATA || '',
        'Microsoft',
        'WindowsApps',
        'Minecraft.exe'
      ),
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

    for (const candidate of candidates) {
      if (candidate && (await exists(candidate))) {
        return { kind: 'exe', target: candidate }
      }
    }

    // Microsoft Store URI fallback works even when WindowsApps EXE isn't directly readable
    return { kind: 'uwp', target: 'minecraft://' }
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

function spawnDetached(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

export async function openOfficialLauncher(
  platform: NodeJS.Platform = process.platform,
  customPath?: string
): Promise<{ launched: boolean; method: string; error?: string }> {
  const target = await detectOfficialLauncherExecutable(platform, customPath)
  if (!target) {
    return {
      launched: false,
      method: 'none',
      error:
        platform === 'darwin'
          ? 'ไม่พบ Minecraft.app ในโฟลเดอร์ Applications กรุณาติดตั้ง Minecraft Launcher ของแท้หรือเลือกตำแหน่งไฟล์ใน Settings'
          : 'ไม่พบ Minecraft Launcher ของแท้ กรุณาเลือกตำแหน่งไฟล์ใน Settings'
    }
  }

  try {
    if (target.kind === 'mac-app') {
      await spawnDetached('open', [target.target])
      return { launched: true, method: 'mac-app' }
    }

    if (target.kind === 'uwp') {
      // Launch Microsoft Store Minecraft Launcher via shell URI
      await spawnDetached('cmd.exe', ['/c', 'start', '', 'shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft'])
      return { launched: true, method: 'uwp-store' }
    }

    try {
      await spawnDetached(target.target, [])
      return { launched: true, method: 'exe' }
    } catch (spawnErr) {
      if (platform === 'win32') {
        await spawnDetached('cmd.exe', [
          '/c',
          'start',
          '',
          'shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft'
        ])
        return { launched: true, method: 'uwp-store-fallback' }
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
