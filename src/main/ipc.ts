import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { BrowserWindow, app, clipboard, dialog, ipcMain, nativeImage, shell } from 'electron'
import { calculateRecommendedRamGb, clampRamGb } from '../shared/ram'
import type {
  BootstrapPayload,
  CrashReportBundle,
  GameProcessEvent,
  LauncherSettings,
  QuickSubFolder,
  SyncProgressEvent,
  UpdateStatus,
  WindowControlAction
} from '../shared/types'
import { loadRemoteConfig } from './config-service'
import { collectCrashReport, sendCrashReportToWebhook } from './crash-reporter'
import { DirectGameLauncher } from './direct-launcher'
import { clearFastBootCache } from './fast-boot'
import { DiscordRpcManager } from './discord-rpc'
import {
  assertSafeBasename,
  listInstalledMods,
  listScreenshots,
  validateLauncherPaths
} from './game-browser'
import { detectOfficialLauncherExecutable, openOfficialLauncher } from './launcher-opener'
import { getLauncherPaths } from './paths'
import {
  closeOfficialLauncher,
  detectActivePlayerName,
  resolveEffectivePlayer,
  resolveOrCreatePlayerProfile
} from './profile-patcher'
import { pingMinecraftServer } from './server-ping'
import { clampBgmVolume, loadSettings, sanitizeManualPlayer, saveSettings } from './settings-store'
import { runSyncPipeline } from './sync-orchestrator'
import { AppUpdaterService } from './updater'

export interface IpcSetupContext {
  getWindow: () => BrowserWindow | null
  remoteConfigUrl: string
  launcherRepoSlug: string
  discordRpc: DiscordRpcManager
}

function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function registerIpcHandlers(ctx: IpcSetupContext): void {
  const userDataDir = app.getPath('userData')
  let latestConfigWebhook = ''
  let latestRuntimeSummary = 'MC 1.20.1 / fabric'
  let latestPackVersion = ''
  let latestProjectName = 'Project 4Edstudio'
  let latestIdleRpcState = 'Roleplay Server'
  let syncInFlight = false
  const gameLauncher = new DirectGameLauncher()

  app.once('before-quit', () => {
    gameLauncher.detachActiveProcess()
  })

  const sendUpdateStatus = (status: UpdateStatus) => {
    const win = ctx.getWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send('launcher:update-status', status)
    }
  }

  const sendGameState = (event: GameProcessEvent) => {
    const win = ctx.getWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send('launcher:game-state', event)
    }
    if (event.state === 'running') {
      void ctx.discordRpc.setActivity(latestProjectName, 'Playing Minecraft')
      void loadSettings(getLauncherPaths(userDataDir).settingsFile).then((s) => {
        if (s.closeOnLaunch) {
          gameLauncher.detachActiveProcess()
          setTimeout(() => {
            const current = ctx.getWindow()
            if (current && !current.isDestroyed()) current.close()
          }, 450)
        }
      })
    } else if (event.state === 'exited') {
      void ctx.discordRpc.setActivity(latestProjectName, latestIdleRpcState)
    }
  }

  const updater = new AppUpdaterService(ctx.launcherRepoSlug, sendUpdateStatus)

  const sendSyncProgress = (event: SyncProgressEvent) => {
    const win = ctx.getWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send('launcher:sync-progress', event)
    }
  }

  ipcMain.handle('launcher:get-bootstrap', async (): Promise<BootstrapPayload> => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const paths = getLauncherPaths(userDataDir, settings.customMinecraftDir)
    const totalSystemBytes = os.totalmem()
    const recommendedRamGb = calculateRecommendedRamGb(totalSystemBytes)

    const { config, fromCache, warning } = await loadRemoteConfig(
      ctx.remoteConfigUrl,
      paths.configCacheFile
    )
    latestConfigWebhook = config.crashReport.webhookUrl
    latestRuntimeSummary = `MC ${config.runtime.minecraftVersion} / ${config.runtime.modLoader} ${config.runtime.loaderVersion}`.trim()
    latestPackVersion = settings.lastPackVersion
    latestProjectName = config.projectName
    latestIdleRpcState = config.discordRpc.state || 'Roleplay Server'

    void ctx.discordRpc.init(config.discordRpc)

    const [officialPlayer, serverStatus, launcherExec] = await Promise.all([
      detectActivePlayerName(paths.accountsJsonPath),
      pingMinecraftServer(config.server.host, config.server.port, 4500),
      detectOfficialLauncherExecutable(process.platform, settings.customLauncherPath)
    ])
    const player = resolveEffectivePlayer(officialPlayer, settings.manualPlayer)

    return {
      appVersion: app.getVersion(),
      platform: process.platform,
      totalSystemBytes,
      recommendedRamGb,
      config,
      configFromCache: fromCache,
      configWarning: warning,
      settings,
      player,
      serverStatus,
      gameDir: paths.gameDir,
      minecraftDir: paths.minecraftDir,
      launcherDetected: Boolean(launcherExec),
      gameRunning: gameLauncher.isRunning()
    }
  })

  ipcMain.handle('launcher:refresh-status', async () => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const paths = getLauncherPaths(userDataDir, settings.customMinecraftDir)

    const { config, fromCache, warning } = await loadRemoteConfig(
      ctx.remoteConfigUrl,
      paths.configCacheFile
    )
    latestConfigWebhook = config.crashReport.webhookUrl
    latestRuntimeSummary = `MC ${config.runtime.minecraftVersion} / ${config.runtime.modLoader} ${config.runtime.loaderVersion}`.trim()

    const [serverStatus, officialPlayer, launcherExec] = await Promise.all([
      pingMinecraftServer(config.server.host, config.server.port, 4500),
      detectActivePlayerName(paths.accountsJsonPath),
      detectOfficialLauncherExecutable(process.platform, settings.customLauncherPath)
    ])
    const player = resolveEffectivePlayer(officialPlayer, settings.manualPlayer)

    return {
      config,
      configFromCache: fromCache,
      configWarning: warning,
      serverStatus,
      player,
      launcherDetected: Boolean(launcherExec)
    }
  })

  ipcMain.handle('launcher:link-username', async (_event, username: string) => {
    const res = await resolveOrCreatePlayerProfile(typeof username === 'string' ? username : '')
    if (res.ok && res.player) {
      const basePaths = getLauncherPaths(userDataDir)
      const settings = await loadSettings(basePaths.settingsFile)
      await saveSettings(basePaths.settingsFile, {
        ...settings,
        manualPlayer: res.player
      })
    }
    return res
  })

  ipcMain.handle('launcher:set-player-profile', async (_event, username: string) => {
    const res = await resolveOrCreatePlayerProfile(typeof username === 'string' ? username : '')
    if (res.ok && res.player) {
      const basePaths = getLauncherPaths(userDataDir)
      const settings = await loadSettings(basePaths.settingsFile)
      await saveSettings(basePaths.settingsFile, {
        ...settings,
        manualPlayer: res.player
      })
    }
    return res
  })

  ipcMain.handle('launcher:unlink-manual-player', async () => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const saved = await saveSettings(basePaths.settingsFile, {
      ...settings,
      manualPlayer: null
    })
    const paths = getLauncherPaths(userDataDir, saved.customMinecraftDir)
    const [officialPlayer, launcherExec] = await Promise.all([
      detectActivePlayerName(paths.accountsJsonPath),
      detectOfficialLauncherExecutable(process.platform, saved.customLauncherPath)
    ])
    return {
      player: resolveEffectivePlayer(officialPlayer, null),
      launcherDetected: Boolean(launcherExec)
    }
  })

  ipcMain.handle('launcher:redetect-official-account', async () => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const paths = getLauncherPaths(userDataDir, settings.customMinecraftDir)
    const [officialPlayer, launcherExec] = await Promise.all([
      detectActivePlayerName(paths.accountsJsonPath),
      detectOfficialLauncherExecutable(process.platform, settings.customLauncherPath)
    ])
    if (officialPlayer) {
      await saveSettings(basePaths.settingsFile, {
        ...settings,
        manualPlayer: null
      })
      return {
        found: true,
        player: { ...officialPlayer, source: 'official' as const },
        launcherDetected: Boolean(launcherExec)
      }
    }
    return {
      found: false,
      player: resolveEffectivePlayer(null, settings.manualPlayer),
      launcherDetected: Boolean(launcherExec)
    }
  })

  ipcMain.handle('launcher:sync-and-play', async () => {
    if (syncInFlight) {
      return { status: 'error', message: 'กำลังดำเนินการซิงก์อยู่แล้ว กรุณารอสักครู่' }
    }
    syncInFlight = true
    try {
      const res = await runSyncPipeline({
        userDataDir,
        remoteConfigUrl: ctx.remoteConfigUrl,
        appVersion: app.getVersion(),
        repair: false,
        onProgress: sendSyncProgress,
        deps: {
          isGameRunning: () => gameLauncher.isRunning(),
          launchDirectGame: (launchOpts) =>
            gameLauncher.launchGame({
              ...launchOpts,
              onStateChange: sendGameState
            })
        }
      })
      if (res.status === 'launched') {
        latestPackVersion = res.packVersion
      }
      return res
    } finally {
      syncInFlight = false
    }
  })

  ipcMain.handle(
    'launcher:repair-pack',
    async (_event, opts: { resetSeedConfigs?: boolean }) => {
      if (syncInFlight) {
        return { status: 'error', message: 'กำลังดำเนินการซิงก์อยู่แล้ว กรุณารอสักครู่' }
      }
      syncInFlight = true
      try {
        const res = await runSyncPipeline({
          userDataDir,
          remoteConfigUrl: ctx.remoteConfigUrl,
          repair: true,
          resetSeedConfigs: Boolean(opts?.resetSeedConfigs),
          onProgress: sendSyncProgress
        })
        if (res.status === 'repaired') {
          latestPackVersion = res.packVersion
        }
        return res
      } finally {
        syncInFlight = false
      }
    }
  )

  ipcMain.handle('launcher:close-official', async () => {
    return closeOfficialLauncher(process.platform)
  })

  ipcMain.handle('launcher:open-official-only', async () => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const res = await openOfficialLauncher(process.platform, settings.customLauncherPath)
    return { launched: res.launched, error: res.error }
  })

  ipcMain.handle('launcher:get-settings', async () => {
    const paths = getLauncherPaths(userDataDir)
    return loadSettings(paths.settingsFile)
  })

  ipcMain.handle('launcher:save-settings', async (_event, next: LauncherSettings) => {
    const paths = getLauncherPaths(userDataDir)
    const totalMem = os.totalmem()
    const sanitized: LauncherSettings = {
      ramGb: next.ramGb === 'auto' ? 'auto' : clampRamGb(next.ramGb, totalMem),
      customMinecraftDir: typeof next.customMinecraftDir === 'string' ? next.customMinecraftDir.trim() : '',
      customLauncherPath: typeof next.customLauncherPath === 'string' ? next.customLauncherPath.trim() : '',
      staffTestMode: Boolean(next.staffTestMode),
      closeOnLaunch: Boolean(next.closeOnLaunch),
      uiSoundsEnabled: typeof next.uiSoundsEnabled === 'boolean' ? next.uiSoundsEnabled : true,
      bgmEnabled: typeof next.bgmEnabled === 'boolean' ? next.bgmEnabled : true,
      bgmVolume: clampBgmVolume(next.bgmVolume),
      language: next.language === 'en' ? 'en' : 'th',
      customJvmArgs: typeof next.customJvmArgs === 'string' ? next.customJvmArgs.trim() : '',
      lastPackVersion: typeof next.lastPackVersion === 'string' ? next.lastPackVersion : '',
      lastInstalledVersionId:
        typeof next.lastInstalledVersionId === 'string' ? next.lastInstalledVersionId : '',
      manualPlayer: sanitizeManualPlayer(next.manualPlayer)
    }
    return saveSettings(paths.settingsFile, sanitized)
  })

  ipcMain.handle('launcher:pick-directory', async (_event, title: string) => {
    const win = ctx.getWindow()
    const options: Electron.OpenDialogOptions = {
      title: title || 'เลือกโฟลเดอร์',
      properties: ['openDirectory']
    }
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })

  ipcMain.handle('launcher:pick-file', async (_event, title: string) => {
    const win = ctx.getWindow()
    const options: Electron.OpenDialogOptions = {
      title: title || 'เลือกไฟล์โปรแกรม',
      properties: ['openFile']
    }
    const res = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })

  ipcMain.handle('launcher:open-game-folder', async () => {
    const paths = getLauncherPaths(userDataDir)
    await fs.mkdir(paths.gameDir, { recursive: true })
    const err = await shell.openPath(paths.gameDir)
    return err === ''
  })

  ipcMain.handle('launcher:open-mods-folder', async () => {
    const target = path.join(getLauncherPaths(userDataDir).gameDir, 'mods')
    await fs.mkdir(target, { recursive: true })
    return (await shell.openPath(target)) === ''
  })

  ipcMain.handle('launcher:open-screenshots-folder', async () => {
    const target = path.join(getLauncherPaths(userDataDir).gameDir, 'screenshots')
    await fs.mkdir(target, { recursive: true })
    return (await shell.openPath(target)) === ''
  })

  ipcMain.handle('launcher:open-sub-folder', async (_event, sub: QuickSubFolder) => {
    const allowed: readonly QuickSubFolder[] = ['game', 'shaderpacks', 'resourcepacks', 'logs']
    if (!allowed.includes(sub)) return false
    const gameDir = getLauncherPaths(userDataDir).gameDir
    const target = sub === 'game' ? gameDir : path.join(gameDir, sub)
    await fs.mkdir(target, { recursive: true })
    return (await shell.openPath(target)) === ''
  })

  ipcMain.handle('launcher:list-mods', async () => {
    return listInstalledMods(getLauncherPaths(userDataDir).gameDir)
  })

  ipcMain.handle('launcher:reveal-mod-file', async (_event, fileName: string) => {
    try {
      const safeName = assertSafeBasename(fileName)
      const full = path.join(getLauncherPaths(userDataDir).gameDir, 'mods', safeName)
      shell.showItemInFolder(full)
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('launcher:list-screenshots', async () => {
    return listScreenshots(getLauncherPaths(userDataDir).gameDir)
  })

  ipcMain.handle('launcher:open-screenshot', async (_event, fileName: string) => {
    try {
      const safeName = assertSafeBasename(fileName)
      const full = path.join(getLauncherPaths(userDataDir).gameDir, 'screenshots', safeName)
      return (await shell.openPath(full)) === ''
    } catch {
      return false
    }
  })

  ipcMain.handle('launcher:copy-screenshot', async (_event, fileName: string) => {
    try {
      const safeName = assertSafeBasename(fileName)
      const full = path.join(getLauncherPaths(userDataDir).gameDir, 'screenshots', safeName)
      const img = nativeImage.createFromPath(full)
      if (img.isEmpty()) return false
      clipboard.writeImage(img)
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('launcher:delete-screenshot', async (_event, fileName: string) => {
    try {
      const safeName = assertSafeBasename(fileName)
      const full = path.join(getLauncherPaths(userDataDir).gameDir, 'screenshots', safeName)
      try {
        await shell.trashItem(full)
      } catch {
        await fs.rm(full, { force: true })
      }
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('launcher:clear-fastboot-cache', async () => {
    try {
      await clearFastBootCache(getLauncherPaths(userDataDir).fastBootCacheFile)
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle(
    'launcher:validate-paths',
    async (_event, opts?: { customMinecraftDir?: string; customLauncherPath?: string }) => {
      const paths = getLauncherPaths(userDataDir, opts?.customMinecraftDir)
      return validateLauncherPaths(paths, opts?.customLauncherPath, process.platform)
    }
  )

  ipcMain.handle('launcher:open-external', async (_event, url: string) => {
    if (!isAllowedExternalUrl(url)) return false
    await shell.openExternal(url)
    return true
  })

  ipcMain.handle('launcher:collect-crash-report', async () => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const paths = getLauncherPaths(userDataDir, settings.customMinecraftDir)
    const officialPlayer = await detectActivePlayerName(paths.accountsJsonPath)
    const player = resolveEffectivePlayer(officialPlayer, settings.manualPlayer)
    const totalMem = os.totalmem()
    const ramGb =
      settings.ramGb === 'auto'
        ? calculateRecommendedRamGb(totalMem)
        : clampRamGb(settings.ramGb, totalMem)

    return collectCrashReport({
      gameDir: paths.gameDir,
      packVersion: latestPackVersion || settings.lastPackVersion || 'unknown',
      ramGb,
      runtimeSummary: latestRuntimeSummary,
      playerName: player?.name
    })
  })

  ipcMain.handle('launcher:send-crash-report', async (_event, bundle: CrashReportBundle) => {
    const basePaths = getLauncherPaths(userDataDir)
    const settings = await loadSettings(basePaths.settingsFile)
    const paths = getLauncherPaths(userDataDir, settings.customMinecraftDir)
    const { config } = await loadRemoteConfig(ctx.remoteConfigUrl, paths.configCacheFile)
    latestConfigWebhook = config.crashReport.webhookUrl || latestConfigWebhook
    return sendCrashReportToWebhook(latestConfigWebhook, bundle)
  })

  ipcMain.handle('launcher:check-update', async (_event, opts?: { silent?: boolean }) => {
    return updater.checkForUpdates(opts)
  })

  ipcMain.handle('launcher:install-update', async () => {
    return updater.installDownloadedUpdate()
  })

  ipcMain.on('launcher:window-control', (_event, action: WindowControlAction) => {
    const win = ctx.getWindow()
    if (!win || win.isDestroyed()) return
    if (action === 'minimize') win.minimize()
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize()
      else win.maximize()
    } else if (action === 'close') {
      win.close()
    }
  })
}
