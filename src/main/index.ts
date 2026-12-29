import { join } from 'node:path'
import { BrowserWindow, app, shell } from 'electron'
import { DiscordRpcManager } from './discord-rpc'
import { registerIpcHandlers } from './ipc'

let mainWindow: BrowserWindow | null = null
const discordRpc = new DiscordRpcManager()

const REMOTE_CONFIG_URL =
  import.meta.env.VITE_REMOTE_CONFIG_URL ??
  process.env.REMOTE_CONFIG_URL ??
  'https://raw.githubusercontent.com/wasdfq/4edstudio-pack/main/config.json'

const LAUNCHER_REPO_SLUG =
  import.meta.env.VITE_LAUNCHER_REPO ??
  process.env.LAUNCHER_REPO ??
  'wasdfq/4edstudio-launcher'

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 690,
    minWidth: 960,
    minHeight: 620,
    show: false,
    frame: false,
    backgroundColor: '#08080A',
    icon: join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  // Defense-in-depth: block unintended renderer navigation away from local bundle/dev server
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devOrigin = process.env.ELECTRON_RENDERER_URL
    if (devOrigin && targetUrl.startsWith(devOrigin)) return
    if (targetUrl.startsWith('file://')) return
    event.preventDefault()
    if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
      void shell.openExternal(targetUrl)
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    registerIpcHandlers({
      getWindow: () => mainWindow,
      remoteConfigUrl: REMOTE_CONFIG_URL,
      launcherRepoSlug: LAUNCHER_REPO_SLUG,
      discordRpc
    })

    createMainWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow()
      }
    })
  })

  app.on('before-quit', () => {
    void discordRpc.destroy()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
