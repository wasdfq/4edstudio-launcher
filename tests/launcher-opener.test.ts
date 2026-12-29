import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  detectOfficialLauncherExecutable,
  openOfficialLauncher
} from '../src/main/launcher-opener'

describe('launcher-opener', () => {
  it('returns null on win32 when standalone, WindowsApps, and Store Appx are absent even if orphaned XboxGames exe exists', async () => {
    const result = await detectOfficialLauncherExecutable('win32', undefined, {
      exists: async (target) => target === 'C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe',
      getStorePackageFamilyName: async () => ''
    })
    expect(result).toBeNull()
  })

  it('returns shell:AppsFolder target when Microsoft Store Appx package is registered', async () => {
    const result = await detectOfficialLauncherExecutable('win32', undefined, {
      exists: async () => false,
      getStorePackageFamilyName: async () => 'Microsoft.4297127D64EC6_8wekyb3d8bbwe'
    })
    expect(result).toEqual({
      kind: 'uwp',
      target: 'shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft'
    })
  })

  it('falls back to XboxGames exe only when Appx check failed (null)', async () => {
    const result = await detectOfficialLauncherExecutable('win32', undefined, {
      exists: async (target) => target === 'C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe',
      getStorePackageFamilyName: async () => null
    })
    expect(result).toEqual({
      kind: 'exe',
      target: 'C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe'
    })
  })

  it('detects standalone MinecraftLauncher.exe and customPath cleanly', async () => {
    const standalone = path.join(
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
      'Minecraft Launcher',
      'MinecraftLauncher.exe'
    )
    const foundStandalone = await detectOfficialLauncherExecutable('win32', undefined, {
      exists: async (target) => target === standalone,
      getStorePackageFamilyName: async () => ''
    })
    expect(foundStandalone).toEqual({ kind: 'exe', target: standalone })

    const custom = 'D:\\Custom\\MinecraftLauncher.exe'
    const foundCustom = await detectOfficialLauncherExecutable('win32', custom, {
      exists: async (target) => target === path.resolve(custom),
      getStorePackageFamilyName: async () => ''
    })
    expect(foundCustom).toEqual({ kind: 'exe', target: path.resolve(custom) })
  })

  it('returns clear Thai guidance error when official launcher is missing', async () => {
    const res = await openOfficialLauncher('win32', undefined, {
      exists: async () => false,
      getStorePackageFamilyName: async () => ''
    })
    expect(res.launched).toBe(false)
    expect(res.method).toBe('none')
    expect(res.error).toContain('minecraft.net/download')
  })
})
