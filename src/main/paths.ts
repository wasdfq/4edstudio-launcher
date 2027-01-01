import os from 'node:os'
import path from 'node:path'

export interface LauncherPaths {
  gameDir: string
  runtimesDir: string
  cacheDir: string
  configCacheFile: string
  fastBootCacheFile: string
  settingsFile: string
  minecraftDir: string
  profilesJsonPath: string
  accountsJsonPath: string
}

export function getDefaultMinecraftDir(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
    return path.join(appData, '.minecraft')
  }
  if (platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'minecraft')
  }
  return path.join(os.homedir(), '.minecraft')
}

export function getLauncherPaths(
  userDataDir: string,
  customMinecraftDir?: string,
  platform: NodeJS.Platform = process.platform
): LauncherPaths {
  const minecraftDir = customMinecraftDir?.trim()
    ? path.resolve(customMinecraftDir.trim())
    : getDefaultMinecraftDir(platform)

  return {
    gameDir: path.join(userDataDir, 'game'),
    runtimesDir: path.join(userDataDir, 'runtimes'),
    cacheDir: path.join(userDataDir, 'cache'),
    configCacheFile: path.join(userDataDir, 'cache', 'remote-config.json'),
    fastBootCacheFile: path.join(userDataDir, 'cache', 'fastboot-cache.json'),
    settingsFile: path.join(userDataDir, 'launcher-settings.json'),
    minecraftDir,
    profilesJsonPath: path.join(minecraftDir, 'launcher_profiles.json'),
    accountsJsonPath: path.join(minecraftDir, 'launcher_accounts.json')
  }
}
