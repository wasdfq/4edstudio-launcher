import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import type {
  BootstrapPayload,
  CrashReportBundle,
  InstalledModInfo,
  LauncherSettings,
  PathValidationStatus,
  ScreenshotInfo,
  SyncProgressEvent,
  UpdateStatus,
  WindowControlAction
} from '@shared/types'
import { ActionBar } from './components/ActionBar'
import { CrashReportModal } from './components/CrashReportModal'
import { HeroStage } from './components/HeroStage'
import { LauncherRunningModal } from './components/LauncherRunningModal'
import { ModsView } from './components/ModsView'
import { NewsFeed } from './components/NewsFeed'
import { ScreenshotsView } from './components/ScreenshotsView'
import { SettingsView } from './components/SettingsView'
import { SidebarRail, type NavTab } from './components/SidebarRail'
import { SplashScreen } from './components/SplashScreen'
import { TitleBar } from './components/TitleBar'
import { UpdateBanner } from './components/UpdateBanner'
import { getUiCopy } from './lib/i18n'
import {
  playClickSound,
  playLaunchSound,
  playSuccessSound,
  setUiSoundsEnabled
} from './lib/ui-sound'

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
      manifestUrl: 'https://raw.githubusercontent.com/wasdfq/4edstudio-pack/main/manifest.json',
      theme: { accentColor: '#F28DCB', heroImageUrl: '', heroVideoUrl: '' },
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
          summary: 'เข้าเล่นเมือง RP พร้อมระบบไมค์เสียงใสและคอนฟิกเฉพาะของ 4Edstudio',
          url: 'https://4edstudio.net',
          imageUrl: '',
          kind: 'news'
        },
        {
          id: 'event-weekend',
          title: 'กิจกรรมค่ำคืนเปิดเมืองวันเสาร์นี้',
          date: '2026-12-28',
          tag: 'Event',
          summary: 'รวมตัวที่จัตุรัสกลางเมืองรับของที่ระลึกประจำซีซั่น',
          url: '',
          imageUrl: '',
          kind: 'news'
        },
        {
          id: 'patch-1-0-2',
          title: 'Patch 1.0.2 — ปรับสมดุลเสียงไมค์',
          date: '2026-12-29',
          tag: 'Patch Notes',
          summary: 'แยกคอนฟิก Simple Voice Chat เป็นแบบ seed-once เพื่อไม่เขียนทับค่าที่ผู้เล่นตั้งไว้',
          url: '',
          imageUrl: '',
          kind: 'changelog'
        },
        {
          id: 'patch-1-0-1',
          title: 'Patch 1.0.1 — เพิ่มระบบซิงก์มอด',
          date: '2026-12-27',
          tag: 'Changelog',
          summary: 'โหลดเฉพาะไฟล์ที่เปลี่ยนแปลงด้วย SHA-256 และปักหมุด IP อัตโนมัติ',
          url: '',
          imageUrl: '',
          kind: 'changelog'
        }
      ]
    },
    configFromCache: false,
    settings: {
      ramGb: 'auto',
      customMinecraftDir: '',
      customLauncherPath: '',
      staffTestMode: false,
      closeOnLaunch: false,
      uiSoundsEnabled: true,
      language: 'th',
      customJvmArgs: '',
      lastPackVersion: '1.0.0',
      lastInstalledVersionId: 'fabric-loader-0.16.9-1.20.1'
    },
    player: { name: 'NatsuRP', uuid: '8667ba71-b85a-4004-af54-457a9734eed7' },
    serverStatus: {
      online: true,
      latencyMs: 28,
      playersOnline: 42,
      playersMax: 100,
      motd: 'Project 4Edstudio Roleplay — Season 1',
      versionName: 'Fabric 1.20.1',
      playersSample: [
        { name: 'NatsuRP', id: '8667ba71-b85a-4004-af54-457a9734eed7' },
        { name: 'Steve', id: '8667ba71-b85a-4004-af54-457a9734eed7' },
        { name: 'Alex', id: 'ec561538-f3fd-461d-aff5-086b22154bce' },
        { name: 'Mina', id: '61699b2e-d327-4a01-91e0-b846d3d64878' },
        { name: 'Kaito', id: '069a79f4-44e9-4726-a5be-fca90e38aaf5' },
        { name: 'Sora', id: '853c80ef-3c37-49fd-aa49-938b674adae6' }
      ]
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
  const [showSplash, setShowSplash] = useState(true)
  const [tab, setTab] = useState<NavTab>('home')
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<SyncProgressEvent | null>(null)
  const [lastLaunchHint, setLastLaunchHint] = useState('')
  const [lastError, setLastError] = useState('')
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null)
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false)
  const prevUpdateDownloadedRef = useRef(false)

  const [mods, setMods] = useState<InstalledModInfo[]>([])
  const [modsLoading, setModsLoading] = useState(false)
  const [screenshots, setScreenshots] = useState<ScreenshotInfo[]>([])
  const [shotsLoading, setShotsLoading] = useState(false)
  const [pathValidation, setPathValidation] = useState<PathValidationStatus | null>(null)

  const [launcherModalOpen, setLauncherModalOpen] = useState(false)
  const [launcherModalMsg, setLauncherModalMsg] = useState('')
  const [closingLauncher, setClosingLauncher] = useState(false)

  const [crashOpen, setCrashOpen] = useState(false)
  const [crashBundle, setCrashBundle] = useState<CrashReportBundle | null>(null)
  const [crashSending, setCrashSending] = useState(false)
  const [crashMessage, setCrashMessage] = useState('')
  const [crashOk, setCrashOk] = useState<boolean | null>(null)

  useEffect(() => {
    const splashTimer = window.setTimeout(() => setShowSplash(false), 820)
    return () => window.clearTimeout(splashTimer)
  }, [])

  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        const payload = api ? await api.getBootstrap() : createPreviewBootstrap()
        if (!active) return
        setData(payload)
        setUiSoundsEnabled(payload.settings.uiSoundsEnabled)
        const accent = payload.config.theme.accentColor?.trim()
        if (accent && accent.toLowerCase() !== '#e34da8') {
          document.documentElement.style.setProperty('--accent', accent)
        }
      } catch (err) {
        if (!active) return
        setBootError((err as Error).message || 'โหลดข้อมูลเริ่มต้นไม่สำเร็จ')
      }
    }
    void init()

    const unsubProgress = api?.onSyncProgress((ev) => setProgress(ev))
    const unsubUpdate = api?.onUpdateStatus((status) => {
      setUpdateStatus(status)
      if (status.downloaded && !prevUpdateDownloadedRef.current) {
        setUpdateBannerDismissed(false)
      }
      prevUpdateDownloadedRef.current = status.downloaded
    })

    // Silent automatic startup update check after splash reveal
    const updateTimer = api
      ? window.setTimeout(() => {
          void api.checkForUpdate({ silent: true }).then((status) => {
            if (!active) return
            setUpdateStatus(status)
            if (status.downloaded && !prevUpdateDownloadedRef.current) {
              setUpdateBannerDismissed(false)
            }
            prevUpdateDownloadedRef.current = status.downloaded
          }).catch(() => undefined)
        }, 1200)
      : undefined

    return () => {
      active = false
      if (updateTimer !== undefined) window.clearTimeout(updateTimer)
      unsubProgress?.()
      unsubUpdate?.()
    }
  }, [api])

  // Load tab-specific data lazily
  useEffect(() => {
    if (!data) return
    if (tab === 'mods') {
      setModsLoading(true)
      if (!api) {
        setMods([
          { fileName: 'fabric-api-0.92.2+1.20.1.jar', sizeBytes: 2140000, modifiedAt: '' },
          { fileName: 'sodium-fabric-0.5.11+mc1.20.1.jar', sizeBytes: 1290000, modifiedAt: '' },
          { fileName: 'voicechat-fabric-1.20.1-2.5.24.jar', sizeBytes: 5400000, modifiedAt: '' },
          { fileName: 'figura-0.1.5+1.20.1-fabric.jar', sizeBytes: 3120000, modifiedAt: '' }
        ])
        setModsLoading(false)
        return
      }
      void api
        .listMods()
        .then(setMods)
        .finally(() => setModsLoading(false))
    } else if (tab === 'screenshots') {
      setShotsLoading(true)
      if (!api) {
        setScreenshots([])
        setShotsLoading(false)
        return
      }
      void api
        .listScreenshots()
        .then(setScreenshots)
        .finally(() => setShotsLoading(false))
    } else if (tab === 'settings') {
      if (!api) {
        setPathValidation({
          gameDirExists: true,
          minecraftDirValid: true,
          launcherValid: true,
          launcherDetail: 'Microsoft Store Launcher (UWP)'
        })
        return
      }
      void api
        .validatePaths({
          customMinecraftDir: data.settings.customMinecraftDir,
          customLauncherPath: data.settings.customLauncherPath
        })
        .then(setPathValidation)
    }
  }, [tab, api, data?.settings.customMinecraftDir, data?.settings.customLauncherPath])

  if (bootError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#0B0A0F] px-6 text-center">
        <p className="font-display text-lg font-bold text-[#F6F4FA]">เปิดใช้งานไม่สำเร็จ</p>
        <p className="max-w-md text-xs text-[#FF9BC0]">{bootError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-2 h-9 rounded-xl bg-gradient-to-r from-[#F28DCB] to-[#A78BFA] px-4 text-xs font-bold text-[#0B0A0F]"
        >
          ลองใหม่
        </button>
      </div>
    )
  }

  // Skeleton shimmer loading state before bootstrap completes
  if (!data) {
    return (
      <div className="flex h-full w-full flex-col bg-[#0B0A0F]">
        <AnimatePresence>{showSplash && <SplashScreen projectName="Project 4Edstudio" />}</AnimatePresence>
        <div className="h-9 border-b border-white/6 bg-[#0E0C14]" />
        <div className="flex flex-1">
          <div className="w-[76px] border-r border-white/6 bg-[#0E0C14]" />
          <div className="flex flex-1 flex-col justify-between p-9">
            <div className="skeleton-shimmer h-11 w-72 rounded-2xl" />
            <div className="space-y-3">
              <div className="skeleton-shimmer h-14 w-96 rounded-2xl" />
              <div className="skeleton-shimmer h-8 w-64 rounded-xl" />
            </div>
            <div className="skeleton-shimmer h-24 w-full rounded-2xl" />
          </div>
          <div className="w-[34%] max-w-[380px] space-y-3 border-l border-white/6 bg-[#13111A] p-5">
            <div className="skeleton-shimmer h-28 rounded-xl" />
            <div className="skeleton-shimmer h-28 rounded-xl" />
            <div className="skeleton-shimmer h-28 rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  const copy = getUiCopy(data.settings.language)
  const featuredNews = data.config.news.filter((n) => n.kind !== 'changelog')
  const changelogItems = data.config.news.filter((n) => n.kind === 'changelog')
  const rightPanelItems = changelogItems.length > 0 ? changelogItems : data.config.news
  const carouselItems = featuredNews.length > 0 ? featuredNews : data.config.news.slice(0, 1)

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
    playLaunchSound()

    if (!api) {
      setBusy(true)
      setProgress({
        stage: 'mods',
        percent: 58,
        message: 'กำลังโหลดมอด 34/120',
        detail: 'mods/voicechat-fabric-1.20.1.jar',
        speedBytesPerSec: 12.4 * 1024 * 1024
      })
      window.setTimeout(() => {
        setBusy(false)
        setProgress(null)
        playSuccessSound()
        setLastLaunchHint(`เปิด Minecraft Launcher แล้ว — กด Play ที่โปรไฟล์ ${data.config.projectName}`)
      }, 1500)
      return
    }

    setBusy(true)
    try {
      const res = await api.syncAndPlay()
      if (res.status === 'launched') {
        playSuccessSound()
        setLastLaunchHint(
          `เปิด Minecraft Launcher แล้ว — กด Play ที่โปรไฟล์ ${data.config.projectName}`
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
    } catch (err) {
      setLastError((err as Error).message || 'เกิดข้อผิดพลาดระหว่างซิงก์')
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
      playSuccessSound()
      setLastLaunchHint('ซ่อมแซมไฟล์เสร็จเรียบร้อย')
      return
    }
    setBusy(true)
    try {
      const res = await api.repairPack({ resetSeedConfigs })
      if (res.status === 'repaired') {
        playSuccessSound()
        setLastLaunchHint(`ซ่อมแซมไฟล์เรียบร้อย (${res.downloadedCount} ไฟล์)`)
      } else if (
        res.status === 'launcher-running' ||
        res.status === 'maintenance' ||
        res.status === 'error'
      ) {
        setLastError(res.message)
      }
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const handleSaveSettings = async (next: LauncherSettings) => {
    setUiSoundsEnabled(next.uiSoundsEnabled)
    setData((prev) => (prev ? { ...prev, settings: next } : prev))
    if (api) {
      const saved = await api.saveSettings(next)
      setUiSoundsEnabled(saved.uiSoundsEnabled)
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
        fullAttachmentText:
          'Project 4Edstudio Crash Report\nPlayer: NatsuRP\nPack Version: 1.0.0\nRuntime: MC 1.20.1 / fabric 0.16.9\nAllocated RAM: 6 GB\n\n=== LATEST.LOG ===\n[Preview log output]'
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

  const handleSwitchAccount = async () => {
    playClickSound()
    if (!api) return
    await api.openOfficialLauncherOnly()
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#0B0A0F]">
      {/* Global corner ambient glows */}
      <div
        className="pointer-events-none absolute -left-24 -top-24 z-0 h-80 w-80 rounded-full blur-[120px]"
        style={{ background: 'rgba(242,141,203,0.16)' }}
      />
      <div
        className="pointer-events-none absolute -bottom-28 right-12 z-0 h-80 w-80 rounded-full blur-[130px]"
        style={{ background: 'rgba(167,139,250,0.14)' }}
      />

      <AnimatePresence>{showSplash && <SplashScreen projectName={data.config.projectName} />}</AnimatePresence>

      <TitleBar
        projectName={data.config.projectName}
        appVersion={data.appVersion}
        onControl={handleWindowControl}
      />

      <div className="relative z-10 flex min-h-0 flex-1">
        <SidebarRail
          activeTab={tab}
          links={data.config.links}
          player={data.player}
          copy={copy}
          onNavigate={setTab}
          onOpenExternal={handleOpenExternal}
          onSwitchAccount={() => void handleSwitchAccount()}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          <AnimatePresence>
            {updateStatus?.available && !updateBannerDismissed && (
              <UpdateBanner
                status={updateStatus}
                copy={copy}
                onInstall={() => void api?.installUpdate()}
                onOpenDownload={handleOpenExternal}
                onDismiss={() => setUpdateBannerDismissed(true)}
              />
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {tab === 'home' && (
              <motion.div
                key="home"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="flex min-h-0 flex-1">
                  <HeroStage
                    config={data.config}
                    configFromCache={data.configFromCache}
                    configWarning={data.configWarning}
                    serverStatus={data.serverStatus}
                    featuredNews={carouselItems}
                    refreshing={refreshing}
                    copy={copy}
                    onRefresh={() => void handleRefresh()}
                    onOpenExternal={handleOpenExternal}
                  />
                  <NewsFeed
                    items={rightPanelItems}
                    copy={copy}
                    onOpenExternal={handleOpenExternal}
                  />
                </div>

                <ActionBar
                  busy={busy}
                  lockedByMaintenance={lockedByMaintenance}
                  progress={progress}
                  lastLaunchHint={lastLaunchHint}
                  lastError={lastError}
                  packVersion={data.settings.lastPackVersion}
                  copy={copy}
                  onSyncAndPlay={() => void handleSyncAndPlay()}
                  onOpenRepair={() => setTab('settings')}
                  onOpenCrashReport={() => void handleOpenCrashReport()}
                />
              </motion.div>
            )}

            {tab === 'mods' && (
              <motion.div
                key="mods"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-0 flex-1 flex-col"
              >
                <ModsView
                  mods={mods}
                  loading={modsLoading}
                  copy={copy}
                  onOpenModsFolder={() => void api?.openModsFolder()}
                />
              </motion.div>
            )}

            {tab === 'screenshots' && (
              <motion.div
                key="screenshots"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-0 flex-1 flex-col"
              >
                <ScreenshotsView
                  screenshots={screenshots}
                  loading={shotsLoading}
                  copy={copy}
                  onOpenFolder={() => void api?.openScreenshotsFolder()}
                  onOpenFile={(fileName) => void api?.openScreenshot(fileName)}
                />
              </motion.div>
            )}

            {tab === 'settings' && (
              <motion.div
                key="settings"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-0 flex-1 flex-col"
              >
                <SettingsView
                  appVersion={data.appVersion}
                  platform={data.platform}
                  totalSystemBytes={data.totalSystemBytes}
                  recommendedRamGb={data.recommendedRamGb}
                  settings={data.settings}
                  gameDir={data.gameDir}
                  minecraftDir={data.minecraftDir}
                  pathValidation={pathValidation}
                  updateStatus={updateStatus}
                  busy={busy}
                  copy={copy}
                  onSaveSettings={handleSaveSettings}
                  onPickDirectory={async (title) => (api ? api.pickDirectory(title) : null)}
                  onPickFile={async (title) => (api ? api.pickFile(title) : null)}
                  onOpenGameFolder={() => void api?.openGameFolder()}
                  onRepair={(resetSeed) => void handleRepair(resetSeed)}
                  onCheckUpdate={() => void api?.checkForUpdate()}
                  onInstallUpdate={() => void api?.installUpdate()}
                  onOpenExternal={handleOpenExternal}
                />
              </motion.div>
            )}
          </AnimatePresence>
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
