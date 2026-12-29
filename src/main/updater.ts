import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '../shared/types'

function normalizeVersion(v: string): string {
  return v.trim().replace(/^v/i, '')
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0)
  const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da > db) return 1
    if (da < db) return -1
  }
  return 0
}

export class AppUpdaterService {
  private status: UpdateStatus
  private onStatus?: (status: UpdateStatus) => void
  private initializedAutoUpdater = false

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
        canAutoInstall: true
      })
    })

    autoUpdater.on('update-not-available', (info) => {
      this.emit({
        checked: true,
        available: false,
        latestVersion: info.version,
        downloading: false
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
        progressPercent: 100
      })
    })

    autoUpdater.on('error', (err) => {
      this.emit({
        checked: true,
        downloading: false,
        error: err.message
      })
    })
  }

  async checkForUpdates(): Promise<UpdateStatus> {
    const currentVersion = app.getVersion()
    this.emit({ currentVersion, error: undefined })

    // Unsigned macOS builds use GitHub Releases API check + in-app .dmg link
    if (process.platform === 'darwin') {
      return this.checkGitHubReleaseForMac(currentVersion)
    }

    if (!app.isPackaged) {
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
      return this.emit({
        checked: true,
        error: `เช็กอัปเดตไม่สำเร็จ: ${(err as Error).message}`
      })
    }
  }

  private async checkGitHubReleaseForMac(currentVersion: string): Promise<UpdateStatus> {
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
      const dmgAsset =
        data.assets?.find(
          (a) =>
            a.name?.endsWith('.dmg') &&
            (process.arch === 'arm64' ? a.name.includes('arm64') : a.name.includes('x64'))
        ) ?? data.assets?.find((a) => a.name?.endsWith('.dmg'))

      return this.emit({
        checked: true,
        available: isNewer,
        latestVersion: latest,
        downloadUrl: dmgAsset?.browser_download_url ?? data.html_url ?? '',
        canAutoInstall: false
      })
    } catch (err) {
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
