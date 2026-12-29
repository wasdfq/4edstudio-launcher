import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { compareSemver, normalizeVersion, selectMacDmgAsset } from '../shared/semver'
import type { UpdateStatus } from '../shared/types'

export class AppUpdaterService {
  private status: UpdateStatus
  private onStatus?: (status: UpdateStatus) => void
  private initializedAutoUpdater = false
  private checking = false
  private silentCheck = false

  constructor(
    private readonly repoSlug: string,
    onStatus?: (status: UpdateStatus) => void
  ) {
    this.onStatus = onStatus
    this.status = {
      checked: false,
      available: false,
      currentVersion: app.getVersion(),
      latestVersion: app.getVersion(),
      downloadUrl: '',
      canAutoInstall: process.platform === 'win32',
      downloaded: false,
      downloading: false,
      progressPercent: 0
    }
  }

  private emit(patch: Partial<UpdateStatus>): UpdateStatus {
    this.status = { ...this.status, ...patch }
    this.onStatus?.(this.status)
    return this.status
  }

  private setupElectronUpdater(): void {
    if (this.initializedAutoUpdater) return
    this.initializedAutoUpdater = true

    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true

    autoUpdater.on('update-available', (info) => {
      this.emit({
        checked: true,
        available: true,
        latestVersion: info.version,
        downloading: true,
        canAutoInstall: true,
        error: undefined
      })
    })

    autoUpdater.on('update-not-available', (info) => {
      this.emit({
        checked: true,
        available: false,
        latestVersion: info.version,
        downloading: false,
        error: undefined
      })
    })

    autoUpdater.on('download-progress', (p) => {
      this.emit({
        downloading: true,
        progressPercent: Math.round(p.percent)
      })
    })

    autoUpdater.on('update-downloaded', (info) => {
      this.emit({
        checked: true,
        available: true,
        latestVersion: info.version,
        downloading: false,
        downloaded: true,
        progressPercent: 100,
        error: undefined
      })
    })

    autoUpdater.on('error', (err) => {
      if (this.silentCheck) {
        this.emit({
          checked: true,
          downloading: false,
          error: undefined
        })
        return
      }
      this.emit({
        checked: true,
        downloading: false,
        error: err.message
      })
    })
  }

  async checkForUpdates(opts?: { silent?: boolean }): Promise<UpdateStatus> {
    if (this.checking || this.status.downloading) {
      return this.status
    }

    const silent = Boolean(opts?.silent)
    this.silentCheck = silent
    this.checking = true

    try {
      const currentVersion = app.getVersion()
      this.emit({ currentVersion, error: undefined })

      // Unsigned macOS builds use GitHub Releases API check + in-app .dmg link
      if (process.platform === 'darwin') {
        return await this.checkGitHubReleaseForMac(currentVersion, silent)
      }

      if (!app.isPackaged) {
        if (silent) return this.status
        return this.emit({
          checked: true,
          available: false,
          latestVersion: currentVersion,
          error: 'โหมดพัฒนา (Dev Mode) ข้ามการอัปเดตอัตโนมัติ'
        })
      }

      this.setupElectronUpdater()
      try {
        await autoUpdater.checkForUpdates()
        return this.status
      } catch (err) {
        if (silent) return this.emit({ checked: true, error: undefined })
        return this.emit({
          checked: true,
          error: `เช็กอัปเดตไม่สำเร็จ: ${(err as Error).message}`
        })
      }
    } finally {
      this.checking = false
    }
  }

  private async checkGitHubReleaseForMac(
    currentVersion: string,
    silent: boolean
  ): Promise<UpdateStatus> {
    const slug = this.repoSlug.trim()
    if (!slug || slug.includes('<owner>')) {
      return this.emit({
        checked: true,
        available: false,
        latestVersion: currentVersion,
        canAutoInstall: false
      })
    }

    try {
      const res = await fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': '4Edstudio-Launcher' },
        signal: AbortSignal.timeout(15_000)
      })
      if (!res.ok) {
        if (silent) {
          return this.emit({
            checked: true,
            available: false,
            canAutoInstall: false,
            error: undefined
          })
        }
        return this.emit({
          checked: true,
          available: false,
          canAutoInstall: false,
          error: `เช็กเวอร์ชันล่าสุดไม่สำเร็จ (HTTP ${res.status})`
        })
      }

      const data = (await res.json()) as {
        tag_name?: string
        html_url?: string
        assets?: Array<{ name?: string; browser_download_url?: string }>
      }

      const latest = normalizeVersion(data.tag_name ?? currentVersion)
      const isNewer = compareSemver(latest, currentVersion) > 0
      const dmgAsset = selectMacDmgAsset(data.assets, process.arch)

      return this.emit({
        checked: true,
        available: isNewer,
        latestVersion: latest,
        downloadUrl: dmgAsset?.browser_download_url ?? data.html_url ?? '',
        canAutoInstall: false,
        error: undefined
      })
    } catch (err) {
      if (silent) {
        return this.emit({
          checked: true,
          available: false,
          canAutoInstall: false,
          error: undefined
        })
      }
      return this.emit({
        checked: true,
        available: false,
        canAutoInstall: false,
        error: `เชื่อมต่อ GitHub ไม่ได้: ${(err as Error).message}`
      })
    }
  }

  installDownloadedUpdate(): boolean {
    if (process.platform === 'win32' && this.status.downloaded) {
      autoUpdater.quitAndInstall(false, true)
      return true
    }
    return false
  }
}
