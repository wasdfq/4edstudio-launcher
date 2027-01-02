import { contextBridge, ipcRenderer } from 'electron'
import type {
  CrashReportBundle,
  GameProcessEvent,
  LauncherApi,
  LauncherSettings,
  QuickSubFolder,
  SyncProgressEvent,
  UpdateStatus,
  WindowControlAction
} from '../shared/types'

const api: LauncherApi = {
  getBootstrap: () => ipcRenderer.invoke('launcher:get-bootstrap'),
  refreshStatus: () => ipcRenderer.invoke('launcher:refresh-status'),
  linkMinecraftUsername: (username: string) =>
    ipcRenderer.invoke('launcher:link-username', username),
  setPlayerProfile: (username: string) =>
    ipcRenderer.invoke('launcher:set-player-profile', username),
  unlinkManualPlayer: () => ipcRenderer.invoke('launcher:unlink-manual-player'),
  redetectOfficialAccount: () => ipcRenderer.invoke('launcher:redetect-official-account'),
  syncAndPlay: () => ipcRenderer.invoke('launcher:sync-and-play'),
  repairPack: (opts: { resetSeedConfigs: boolean }) =>
    ipcRenderer.invoke('launcher:repair-pack', opts),
  closeOfficialLauncher: () => ipcRenderer.invoke('launcher:close-official'),
  openOfficialLauncherOnly: () => ipcRenderer.invoke('launcher:open-official-only'),
  getSettings: () => ipcRenderer.invoke('launcher:get-settings'),
  saveSettings: (settings: LauncherSettings) =>
    ipcRenderer.invoke('launcher:save-settings', settings),
  pickDirectory: (title: string) => ipcRenderer.invoke('launcher:pick-directory', title),
  pickFile: (title: string) => ipcRenderer.invoke('launcher:pick-file', title),
  openGameFolder: () => ipcRenderer.invoke('launcher:open-game-folder'),
  openModsFolder: () => ipcRenderer.invoke('launcher:open-mods-folder'),
  openScreenshotsFolder: () => ipcRenderer.invoke('launcher:open-screenshots-folder'),
  openSubFolder: (sub: QuickSubFolder) => ipcRenderer.invoke('launcher:open-sub-folder', sub),
  listMods: () => ipcRenderer.invoke('launcher:list-mods'),
  revealModFile: (fileName: string) => ipcRenderer.invoke('launcher:reveal-mod-file', fileName),
  listScreenshots: () => ipcRenderer.invoke('launcher:list-screenshots'),
  openScreenshot: (fileName: string) => ipcRenderer.invoke('launcher:open-screenshot', fileName),
  copyScreenshot: (fileName: string) => ipcRenderer.invoke('launcher:copy-screenshot', fileName),
  deleteScreenshot: (fileName: string) => ipcRenderer.invoke('launcher:delete-screenshot', fileName),
  clearFastBootCache: () => ipcRenderer.invoke('launcher:clear-fastboot-cache'),
  validatePaths: (opts: { customMinecraftDir?: string; customLauncherPath?: string }) =>
    ipcRenderer.invoke('launcher:validate-paths', opts),
  openExternal: (url: string) => ipcRenderer.invoke('launcher:open-external', url),
  collectCrashReport: () => ipcRenderer.invoke('launcher:collect-crash-report'),
  sendCrashReport: (bundle: CrashReportBundle) =>
    ipcRenderer.invoke('launcher:send-crash-report', bundle),
  checkForUpdate: (opts?: { silent?: boolean }) =>
    ipcRenderer.invoke('launcher:check-update', opts),
  installUpdate: () => ipcRenderer.invoke('launcher:install-update'),
  windowControl: (action: WindowControlAction) => {
    ipcRenderer.send('launcher:window-control', action)
  },
  onSyncProgress: (callback: (event: SyncProgressEvent) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: SyncProgressEvent) => callback(data)
    ipcRenderer.on('launcher:sync-progress', listener)
    return () => {
      ipcRenderer.removeListener('launcher:sync-progress', listener)
    }
  },
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: UpdateStatus) => callback(data)
    ipcRenderer.on('launcher:update-status', listener)
    return () => {
      ipcRenderer.removeListener('launcher:update-status', listener)
    }
  },
  onGameState: (callback: (event: GameProcessEvent) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: GameProcessEvent) => callback(data)
    ipcRenderer.on('launcher:game-state', listener)
    return () => {
      ipcRenderer.removeListener('launcher:game-state', listener)
    }
  }
}

contextBridge.exposeInMainWorld('launcherAPI', api)
