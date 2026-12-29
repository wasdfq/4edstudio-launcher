import { useEffect, useState } from 'react'
import type {
  BootstrapPayload,
  CrashReportBundle,
  LauncherSettings,
  SyncProgressEvent,
  UpdateStatus,
  WindowControlAction
} from '@shared/types'
import { ActionBar } from './components/ActionBar'
import { CrashReportModal } from './components/CrashReportModal'
import { HeroStage } from './components/HeroStage'
import { LauncherRunningModal } from './components/LauncherRunningModal'
import { NewsFeed } from './components/NewsFeed'
import { SettingsView } from './components/SettingsView'
import { SidebarRail, type NavTab } from './components/SidebarRail'
import { TitleBar } from './components/TitleBar'

/**
 * Browser preview fallback strictly when running Vite outside Electron
 * (window.launcherAPI is always injected inside the real Electron app).
 */
function createPreviewBootstrap(): BootstrapPayload {
  return {
    appVersion: '1.0.0',
    platform: 'win32',
    totalSystemBytes: 16 * 1024 ** 3,
    recommendedRamGb: 6,
    config: {
      projectName: 'Project 4Edstudio',
      server: {
        name: '4Edstudio Roleplay — Season 1',
        host: 'play.4edstudio.net',
        port: 25565,
        pinToServerList: true
      },
      maintenance: { enabled: false, message: '', allowedNames: [] },
      runtime: {
        minecraftVersion: '1.20.1',
        modLoader: 'fabric',
        loaderVersion: '0.16.9',
        javaVersion: 17
      },
      manifestUrl: 'https://raw.githubusercontent.com/4Edstudio/4edstudio-pack/main/manifest.json',
      theme: { accentColor: '#E34DA8', heroImageUrl: '' },
      links: {
        discord: 'https://discord.gg/4edstudio',
        rules: 'https://4edstudio.net/rules',
        website: 'https://4edstudio.net'
      },
      discordRpc: { enabled: false, clientId: '', details: '', state: '' },
      crashReport: { webhookUrl: '' },
      news: [
        {
          id: 'season-1',
          title: 'เปิดซีซั่น 1 อย่างเป็นทางการ',
          date: '2026-12-29',
          tag: 'Announcement',
          summary:
            'กด Sync & Play เพื่อให้ระบบลง Java, Fabric และมอดทั้งหมดให้อัตโนมัติ แล้วเข้าผ่าน Minecraft Launcher ของแท้ได้เลย',
          url: 'https://4edstudio.net'
        },
        {
          id: 'voice-setup',
          title: 'อัปเดตคอนฟิกไมโครโฟน Simple Voice Chat',
          date: '2026-12-28',
          tag: 'Patch Notes',
          summary:
            'ค่าไมโครโฟนที่ผู้เล่นปรับไว้จะไม่ถูกลบเวลาอัปเดตแพตช์ใหม่ แต่กดรีเซ็ตกลับค่าเริ่มต้นได้ในหน้า Settings',
          url: ''
        },
        {
          id: 'rp-guidelines',
          title: 'ข้อตกลงการเล่น Roleplay ของเมือง',
          date: '2026-12-25',
          tag: 'Guide',
          summary: 'อ่านกติกาก่อนเข้าเล่นครั้งแรกเพื่อบรรยากาศการสวมบทบาทที่สนุกสำหรับทุกคน',
          url: 'https://4edstudio.net/rules'
        }
      ]
    },
    configFromCache: false,
    settings: {
      ramGb: 'auto',
      customMinecraftDir: '',
      customLauncherPath: '',
      staffTestMode: false,
      lastPackVersion: '1.0.0',
      lastInstalledVersionId: 'fabric-loader-0.16.9-1.20.1'
    },
    player: { name: 'NatsuRP', uuid: 'preview-uuid' },
    serverStatus: {
      online: true,
      latencyMs: 32,
      playersOnline: 42,
      playersMax: 120,
      motd: 'Project 4Edstudio Roleplay — Season 1 Live Now',
      versionName: 'Fabric 1.20.1'
    },
    gameDir: 'C:\\Users\\Player\\AppData\\Roaming\\4edstudio-launcher\\game',
    minecraftDir: 'C:\\Users\\Player\\AppData\\Roaming\\.minecraft',
    launcherDetected: true
  }
}

export function App() {
  const api = window.launcherAPI
  const [data, setData] = useState<BootstrapPayload | null>(null)
  const [bootError, setBootError] = useState('')
  const [tab, setTab] = useState<NavTab>('home')
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<SyncProgressEvent | null>(null)
  const [lastLaunchHint, setLastLaunchHint] = useState('')
  const [lastError, setLastError] = useState('')
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null)

  // Modals
  const [launcherModalOpen, setLauncherModalOpen] = useState(false)
  const [launcherModalMsg, setLauncherModalMsg] = useState('')
  const [closingLauncher, setClosingLauncher] = useState(false)

  const [crashOpen, setCrashOpen] = useState(false)
  const [crashBundle, setCrashBundle] = useState<CrashReportBundle | null>(null)
  const [crashSending, setCrashSending] = useState(false)
  const [crashMessage, setCrashMessage] = useState('')
  const [crashOk, setCrashOk] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        const payload = api ? await api.getBootstrap() : createPreviewBootstrap()
        if (!active) return
        setData(payload)
        const accent = payload.config.theme.accentColor?.trim()
        if (accent) {
          document.documentElement.style.setProperty('--accent-primary', accent)
          if (accent.toLowerCase() !== '#e34da8') {
            document.documentElement.style.setProperty('--accent-soft', accent)
          }
        }
      } catch (err) {
        if (!active) return
        setBootError((err as Error).message || 'โหลดข้อมูลเริ่มต้นไม่สำเร็จ')
      }
    }
    void init()

    const unsubProgress = api?.onSyncProgress((ev) => setProgress(ev))
    const unsubUpdate = api?.onUpdateStatus((status) => setUpdateStatus(status))
    return () => {
      active = false
      unsubProgress?.()
      unsubUpdate?.()
    }
  }, [api])

  if (bootError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#08080A] px-6 text-center">
        <p className="font-display text-base font-bold text-[#F4F4F6]">เปิดใช้งานไม่สำเร็จ</p>
        <p className="max-w-md text-xs text-[#FF8CB5]">{bootError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-2 h-9 rounded-lg bg-[#F29BD9] px-4 text-xs font-bold text-[#08080A]"
        >
          ลองใหม่
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#08080A] text-sm text-[#8E8E9E]">
        กำลังโหลด Project 4Edstudio...
      </div>
    )
  }

  const allowedStaff = (() => {
    if (data.settings.staffTestMode) return true
    if (!data.player) return false
    const allowed = data.config.maintenance.allowedNames.map((n) => n.toLowerCase())
    return (
      allowed.includes(data.player.name.toLowerCase()) ||
      allowed.includes(data.player.uuid.toLowerCase())
    )
  })()

  const lockedByMaintenance = data.config.maintenance.enabled && !allowedStaff

  const handleWindowControl = (action: WindowControlAction) => {
    if (api) api.windowControl(action)
  }

  const handleOpenExternal = (url: string) => {
    if (!url) return
    if (api) void api.openExternal(url)
    else window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleRefresh = async () => {
    if (!api) return
    setRefreshing(true)
    try {
      const next = await api.refreshStatus()
      setData((prev) => (prev ? { ...prev, ...next } : prev))
    } finally {
      setRefreshing(false)
    }
  }

  const handleSyncAndPlay = async () => {
    setLastError('')
    setLastLaunchHint('')
    if (!api) {
      setBusy(true)
      setProgress({ stage: 'mods', percent: 68, message: 'กำลังตรวจสอบไฟล์มอด (ตัวอย่างพรีวิว)...' })
      window.setTimeout(() => {
        setBusy(false)
        setProgress(null)
        setLastLaunchHint('เปิด Minecraft Launcher แล้ว — กด Play ที่โปรไฟล์ Project 4Edstudio ได้เลย!')
      }, 900)
      return
    }

    setBusy(true)
    try {
      const res = await api.syncAndPlay()
      if (res.status === 'launched') {
        setLastLaunchHint(
          `เปิด Minecraft Launcher แล้ว — กด Play ที่โปรไฟล์ ${data.config.projectName} ได้เลย!`
        )
        setData((prev) =>
          prev
            ? {
                ...prev,
                settings: {
                  ...prev.settings,
                  lastPackVersion: res.packVersion,
                  lastInstalledVersionId: res.versionId
                }
              }
            : prev
        )
      } else if (res.status === 'launcher-running') {
        setLauncherModalMsg(res.message)
        setLauncherModalOpen(true)
      } else if (res.status === 'maintenance' || res.status === 'error') {
        setLastError(res.message)
      }
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const handleCloseLauncherAndRetry = async () => {
    if (!api) return
    setClosingLauncher(true)
    try {
      const closed = await api.closeOfficialLauncher()
      if (!closed) {
        setLauncherModalMsg(
          'ยังปิด Minecraft Launcher ไม่สำเร็จ กรุณาปิดด้วยตัวเองแล้วกดลองใหม่อีกครั้ง'
        )
        return
      }
      setLauncherModalOpen(false)
      await handleSyncAndPlay()
    } catch (err) {
      setLauncherModalMsg((err as Error).message || 'ปิด Minecraft Launcher ไม่สำเร็จ')
    } finally {
      setClosingLauncher(false)
    }
  }

  const handleRepair = async (resetSeedConfigs: boolean) => {
    setTab('home')
    setLastError('')
    setLastLaunchHint('')
    if (!api) {
      setLastLaunchHint('ซ่อมแซมไฟล์เสร็จเรียบร้อย (โหมดพรีวิว)')
      return
    }
    setBusy(true)
    try {
      const res = await api.repairPack({ resetSeedConfigs })
      if (res.status === 'repaired') {
        setLastLaunchHint(
          `ซ่อมแซมไฟล์เรียบร้อย (โหลดใหม่ ${res.downloadedCount} ไฟล์)`
        )
      } else if (res.status === 'launcher-running' || res.status === 'maintenance' || res.status === 'error') {
        setLastError(res.message)
      }
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const handleSaveSettings = async (next: LauncherSettings) => {
    setData((prev) => (prev ? { ...prev, settings: next } : prev))
    if (api) {
      const saved = await api.saveSettings(next)
      setData((prev) => (prev ? { ...prev, settings: saved } : prev))
    }
  }

  const handleOpenCrashReport = async () => {
    setCrashMessage('')
    setCrashOk(null)
    setCrashOpen(true)
    if (!api) {
      setCrashBundle({
        createdAt: new Date().toISOString(),
        packVersion: data.settings.lastPackVersion || '1.0.0',
        runtimeSummary: 'MC 1.20.1 / fabric 0.16.9',
        playerName: data.player?.name || 'Player',
        ramGb: data.recommendedRamGb,
        osSummary: 'Windows 11 x64 / 16 GB RAM',
        crashFileName: null,
        summaryText:
          'Project 4Edstudio Crash Report\nPlayer: NatsuRP\nPack Version: 1.0.0\nRuntime: MC 1.20.1 / fabric 0.16.9\nAllocated RAM: 6 GB',
        fullAttachmentText: '=== LATEST.LOG ===\n[Preview log output]'
      })
      return
    }
    setCrashBundle(null)
    const bundle = await api.collectCrashReport()
    setCrashBundle(bundle)
  }

  const handleSendCrashReport = async () => {
    if (!api || !crashBundle) return
    setCrashSending(true)
    setCrashMessage('')
    try {
      const res = await api.sendCrashReport(crashBundle)
      setCrashOk(res.ok)
      setCrashMessage(res.ok ? 'ส่งรายงานให้ทีมงานเรียบร้อยแล้ว!' : res.error || 'ส่งไม่สำเร็จ')
    } catch (err) {
      setCrashOk(false)
      setCrashMessage((err as Error).message || 'ส่งรายงานไม่สำเร็จ')
    } finally {
      setCrashSending(false)
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#08080A]">
      <TitleBar
        projectName={data.config.projectName}
        appVersion={data.appVersion}
        onControl={handleWindowControl}
      />

      <div className="flex min-h-0 flex-1">
        <SidebarRail
          activeTab={tab}
          links={data.config.links}
          onNavigate={setTab}
          onOpenExternal={handleOpenExternal}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          {tab === 'home' ? (
            <>
              <div className="flex min-h-0 flex-1">
                <HeroStage
                  config={data.config}
                  configFromCache={data.configFromCache}
                  configWarning={data.configWarning}
                  serverStatus={data.serverStatus}
                  player={data.player}
                  refreshing={refreshing}
                  onRefresh={() => void handleRefresh()}
                />
                <NewsFeed news={data.config.news} onOpenExternal={handleOpenExternal} />
              </div>

              <ActionBar
                busy={busy}
                lockedByMaintenance={lockedByMaintenance}
                progress={progress}
                lastLaunchHint={lastLaunchHint}
                lastError={lastError}
                packVersion={data.settings.lastPackVersion}
                onSyncAndPlay={() => void handleSyncAndPlay()}
                onOpenRepair={() => setTab('settings')}
                onOpenCrashReport={() => void handleOpenCrashReport()}
              />
            </>
          ) : (
            <SettingsView
              appVersion={data.appVersion}
              platform={data.platform}
              totalSystemBytes={data.totalSystemBytes}
              recommendedRamGb={data.recommendedRamGb}
              settings={data.settings}
              gameDir={data.gameDir}
              minecraftDir={data.minecraftDir}
              updateStatus={updateStatus}
              busy={busy}
              onSaveSettings={handleSaveSettings}
              onPickDirectory={async (title) => (api ? api.pickDirectory(title) : null)}
              onPickFile={async (title) => (api ? api.pickFile(title) : null)}
              onOpenGameFolder={() => void api?.openGameFolder()}
              onRepair={(resetSeed) => void handleRepair(resetSeed)}
              onCheckUpdate={() => void api?.checkForUpdate()}
              onInstallUpdate={() => void api?.installUpdate()}
              onOpenExternal={handleOpenExternal}
            />
          )}
        </main>
      </div>

      <LauncherRunningModal
        open={launcherModalOpen}
        message={launcherModalMsg}
        closing={closingLauncher}
        onCloseLauncherAndRetry={() => void handleCloseLauncherAndRetry()}
        onCancel={() => setLauncherModalOpen(false)}
      />

      <CrashReportModal
        open={crashOpen}
        bundle={crashBundle}
        webhookConfigured={Boolean(data.config.crashReport.webhookUrl)}
        sending={crashSending}
        sendMessage={crashMessage}
        sendOk={crashOk}
        onSend={() => void handleSendCrashReport()}
        onClose={() => setCrashOpen(false)}
      />
    </div>
  )
}
