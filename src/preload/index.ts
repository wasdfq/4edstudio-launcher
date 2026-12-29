import { contextBridge, ipcRenderer } from 'electron'
import type {
  CrashReportBundle,
  LauncherApi,
  LauncherSettings,
  SyncProgressEvent,
  UpdateStatus,
  WindowControlAction
} from '../shared/types'

const api: LauncherApi = {
  getBootstrap: () => ipcRenderer.invoke('launcher:get-bootstrap'),
  refreshStatus: () => ipcRenderer.invoke('launcher:refresh-status'),
  syncAndPlay: () => ipcRenderer.invoke('launcher:sync-and-play'),
  repairPack: (opts: { resetSeedConfigs: boolean }) =>
    ipcRenderer.invoke('launcher:repair-pack', opts),
  closeOfficialLauncher: () => ipcRenderer.invoke('launcher:close-official'),
  getSettings: () => ipcRenderer.invoke('launcher:get-settings'),
  saveSettings: (settings: LauncherSettings) =>
    ipcRenderer.invoke('launcher:save-settings', settings),
  pickDirectory: (title: string) => ipcRenderer.invoke('launcher:pick-directory', title),
  pickFile: (title: string) => ipcRenderer.invoke('launcher:pick-file', title),
  openGameFolder: () => ipcRenderer.invoke('launcher:open-game-folder'),
  openExternal: (url: string) => ipcRenderer.invoke('launcher:open-external', url),
  collectCrashReport: () => ipcRenderer.invoke('launcher:collect-crash-report'),
  sendCrashReport: (bundle: CrashReportBundle) =>
    ipcRenderer.invoke('launcher:send-crash-report', bundle),
  checkForUpdate: () => ipcRenderer.invoke('launcher:check-update'),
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
  }
}

contextBridge.exposeInMainWorld('launcherAPI', api)
