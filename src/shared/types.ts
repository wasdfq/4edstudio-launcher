export type ModLoaderType = 'fabric' | 'forge' | 'neoforge' | 'vanilla'

export type FileSyncPolicy = 'sync' | 'seed-once'

export type UiLanguage = 'th' | 'en'

export type NewsKind = 'news' | 'changelog'

export interface RuntimeConfig {
  minecraftVersion: string
  modLoader: ModLoaderType
  loaderVersion: string
  javaVersion: number
}

export interface ServerConfig {
  name: string
  host: string
  port: number
  pinToServerList: boolean
}

export interface MaintenanceConfig {
  enabled: boolean
  message: string
  allowedNames: string[]
}

export interface ThemeConfig {
  accentColor: string
  heroImageUrl: string
  heroVideoUrl: string
}

export interface LinksConfig {
  discord: string
  rules: string
  website: string
}

export interface DiscordRpcConfig {
  enabled: boolean
  clientId: string
  details: string
  state: string
}

export interface CrashReportConfig {
  webhookUrl: string
}

export interface NewsItem {
  id: string
  title: string
  date: string
  tag: string
  summary: string
  url: string
  imageUrl: string
  kind: NewsKind
}

export interface RemoteConfig {
  projectName: string
  server: ServerConfig
  maintenance: MaintenanceConfig
  runtime: RuntimeConfig
  manifestUrl: string
  theme: ThemeConfig
  links: LinksConfig
  discordRpc: DiscordRpcConfig
  crashReport: CrashReportConfig
  news: NewsItem[]
}

export interface ManifestFileEntry {
  path: string
  sha256: string
  size: number
  policy: FileSyncPolicy
  url: string
}

export interface PackManifest {
  packVersion: string
  generatedAt: string
  managedDirs: string[]
  preservedPaths: string[]
  files: ManifestFileEntry[]
}

export interface LauncherSettings {
  ramGb: number | 'auto'
  customMinecraftDir: string
  customLauncherPath: string
  staffTestMode: boolean
  closeOnLaunch: boolean
  uiSoundsEnabled: boolean
  bgmEnabled: boolean
  bgmVolume: number
  language: UiLanguage
  customJvmArgs: string
  lastPackVersion: string
  lastInstalledVersionId: string
  manualPlayer: DetectedPlayer | null
}

export type PlayerAccountSource = 'official' | 'manual' | 'offline'

export interface DetectedPlayer {
  name: string
  uuid: string
  source?: PlayerAccountSource
}

export interface GameProcessEvent {
  state: 'idle' | 'launching' | 'running' | 'exited'
  pid?: number
  exitCode?: number | null
  crashed?: boolean
  errorSummary?: string
}

export interface LinkUsernameResult {
  ok: boolean
  player?: DetectedPlayer
  error?: string
}

export interface PlayerSampleEntry {
  name: string
  id: string
}

export interface ServerStatus {
  online: boolean
  latencyMs: number | null
  playersOnline: number
  playersMax: number
  motd: string
  versionName: string
  playersSample: PlayerSampleEntry[]
  error?: string
}

export type SyncStage =
  | 'idle'
  | 'checking'
  | 'java'
  | 'loader'
  | 'assets'
  | 'mods'
  | 'servers'
  | 'profile'
  | 'launching'
  | 'done'
  | 'error'

export interface SyncProgressEvent {
  stage: SyncStage
  message: string
  percent: number
  detail?: string
  speedBytesPerSec?: number
  filesDone?: number
  filesTotal?: number
}

export type SyncResult =
  | {
      status: 'launched'
      versionId: string
      packVersion: string
      downloadedCount: number
      deletedCount: number
      launchMethod: string
      fastBoot?: boolean
    }
  | {
      status: 'repaired'
      packVersion: string
      downloadedCount: number
      deletedCount: number
    }
  | {
      status: 'launcher-running'
      message: string
    }
  | {
      status: 'game-running'
      message: string
    }
  | {
      status: 'account-required'
      message: string
    }
  | {
      status: 'maintenance'
      message: string
    }
  | {
      status: 'error'
      message: string
    }

export interface InstalledModInfo {
  fileName: string
  sizeBytes: number
  modifiedAt: string
  displayName?: string
  version?: string
  iconDataUrl?: string
}

export interface ScreenshotInfo {
  fileName: string
  sizeBytes: number
  modifiedAt: string
  dataUrl: string
}

export interface PathValidationStatus {
  gameDirExists: boolean
  minecraftDirValid: boolean
  launcherValid: boolean
  launcherDetail: string
}

export interface CrashReportBundle {
  createdAt: string
  packVersion: string
  runtimeSummary: string
  playerName: string
  ramGb: number
  osSummary: string
  crashFileName: string | null
  summaryText: string
  fullAttachmentText: string
}

export interface CrashReportSendResult {
  ok: boolean
  status?: number
  error?: string
}

export interface UpdateStatus {
  checked: boolean
  available: boolean
  currentVersion: string
  latestVersion: string
  downloadUrl: string
  canAutoInstall: boolean
  downloaded: boolean
  downloading: boolean
  progressPercent: number
  error?: string
}

export interface BootstrapPayload {
  appVersion: string
  platform: 'win32' | 'darwin' | 'linux' | string
  totalSystemBytes: number
  recommendedRamGb: number
  config: RemoteConfig
  configFromCache: boolean
  configWarning?: string
  settings: LauncherSettings
  player: DetectedPlayer | null
  serverStatus: ServerStatus
  gameDir: string
  minecraftDir: string
  launcherDetected: boolean
  gameRunning: boolean
}

export type WindowControlAction = 'minimize' | 'maximize' | 'close'

export type QuickSubFolder = 'game' | 'shaderpacks' | 'resourcepacks' | 'logs'

export interface LauncherApi {
  getBootstrap: () => Promise<BootstrapPayload>
  refreshStatus: () => Promise<{
    config: RemoteConfig
    configFromCache: boolean
    configWarning?: string
    serverStatus: ServerStatus
    player: DetectedPlayer | null
    launcherDetected: boolean
  }>
  linkMinecraftUsername: (username: string) => Promise<LinkUsernameResult>
  setPlayerProfile: (username: string) => Promise<LinkUsernameResult>
  unlinkManualPlayer: () => Promise<{
    player: DetectedPlayer | null
    launcherDetected: boolean
  }>
  redetectOfficialAccount: () => Promise<{
    found: boolean
    player: DetectedPlayer | null
    launcherDetected: boolean
  }>
  syncAndPlay: () => Promise<SyncResult>
  repairPack: (opts: { resetSeedConfigs: boolean }) => Promise<SyncResult>
  closeOfficialLauncher: () => Promise<boolean>
  openOfficialLauncherOnly: () => Promise<{ launched: boolean; error?: string }>
  getSettings: () => Promise<LauncherSettings>
  saveSettings: (settings: LauncherSettings) => Promise<LauncherSettings>
  pickDirectory: (title: string) => Promise<string | null>
  pickFile: (title: string) => Promise<string | null>
  openGameFolder: () => Promise<boolean>
  openModsFolder: () => Promise<boolean>
  openScreenshotsFolder: () => Promise<boolean>
  openSubFolder: (sub: QuickSubFolder) => Promise<boolean>
  listMods: () => Promise<InstalledModInfo[]>
  revealModFile: (fileName: string) => Promise<boolean>
  listScreenshots: () => Promise<ScreenshotInfo[]>
  openScreenshot: (fileName: string) => Promise<boolean>
  copyScreenshot: (fileName: string) => Promise<boolean>
  deleteScreenshot: (fileName: string) => Promise<boolean>
  clearFastBootCache: () => Promise<boolean>
  validatePaths: (opts: {
    customMinecraftDir?: string
    customLauncherPath?: string
  }) => Promise<PathValidationStatus>
  openExternal: (url: string) => Promise<boolean>
  collectCrashReport: () => Promise<CrashReportBundle>
  sendCrashReport: (bundle: CrashReportBundle) => Promise<CrashReportSendResult>
  checkForUpdate: (opts?: { silent?: boolean }) => Promise<UpdateStatus>
  installUpdate: () => Promise<boolean>
  windowControl: (action: WindowControlAction) => void
  onSyncProgress: (callback: (event: SyncProgressEvent) => void) => () => void
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void
  onGameState: (callback: (event: GameProcessEvent) => void) => () => void
}
