import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  BootstrapPayload,
  CrashReportBundle,
  InstalledModInfo,
  LauncherSettings,
  LinkUsernameResult,
  PathValidationStatus,
  ScreenshotInfo,
  SyncProgressEvent,
  UpdateStatus,
  WindowControlAction
} from '@shared/types'
import { AccountModal } from './components/AccountModal'
import { CrashReportModal } from './components/CrashReportModal'
import { HeroStage } from './components/HeroStage'
import { LauncherRunningModal } from './components/LauncherRunningModal'
import { ModsView } from './components/ModsView'
import { ScreenshotsView } from './components/ScreenshotsView'
import { SettingsView } from './components/SettingsView'
import { StartupSplash } from './components/StartupSplash'
import { TopNavBar, type NavTab } from './components/TopNavBar'
import { UpdateBanner } from './components/UpdateBanner'
import { getUiCopy } from './lib/i18n'
import {
  bindAmbientAutoUnlock,
  disposeAmbientMusic,
  setAmbientMusicState
} from './lib/ambient-music'
import {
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
      theme: { accentColor: '#F29BD9', heroImageUrl: '', heroVideoUrl: '' },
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
          tag: 'News',
          summary: 'เข้าเล่นเมือง RP พร้อมระบบเสียงไมค์และคอนฟิกเฉพาะของ 4Edstudio',
          url: 'https://4edstudio.net',
          imageUrl: '',
          kind: 'news'
        },
        {
          id: 'patch-1-0-2',
          title: 'Patch 1.0.2 — แยกคอนฟิกเสียงไมค์ seed-once',
          date: '2026-12-29',
          tag: 'Patch',
          summary: 'ค่าไมโครโฟนที่ผู้เล่นปรับไว้จะไม่ถูกเขียนทับเวลาอัปเดตมอด',
          url: '',
          imageUrl: '',
          kind: 'changelog'
        },
        {
          id: 'event-weekend',
          title: 'รวมตัวคืนเปิดเมืองวันเสาร์นี้',
          date: '2026-12-28',
          tag: 'News',
          summary: 'พบกันที่จัตุรัสกลางเมืองเพื่อร่วมเปิดเรื่องราวซีซั่นแรก',
          url: '',
          imageUrl: '',
          kind: 'news'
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
      bgmEnabled: true,
      bgmVolume: 0.22,
      language: 'th',
      customJvmArgs: '',
      lastPackVersion: '1.0.0',
      lastInstalledVersionId: 'fabric-loader-0.16.9-1.20.1',
      manualPlayer: null
    },
    player: { name: 'NatsuRP', uuid: '8667ba71-b85a-4004-af54-457a9734eed7', source: 'official' },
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
        { name: 'Kaito', id: '069a79f4-44e9-4726-a5be-fca90e38aaf5' }
      ]
    },
    gameDir: 'C:\\Users\\Player\\AppData\\Roaming\\4edstudio-launcher\\game',
    minecraftDir: 'C:\\Users\\Player\\AppData\\Roaming\\.minecraft',
    launcherDetected: true,
    gameRunning: false
  }
}

export function App() {
  const api = window.launcherAPI
  const [data, setData] = useState<BootstrapPayload | null>(null)
  const [bootError, setBootError] = useState('')
  const [splashDone, setSplashDone] = useState(false)
  const handleSplashComplete = useCallback(() => setSplashDone(true), [])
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

  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [accountPrompt, setAccountPrompt] = useState('')
  const [gameRunning, setGameRunning] = useState(false)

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
        setGameRunning(payload.gameRunning)
        setUiSoundsEnabled(payload.settings.uiSoundsEnabled)
        const accent = payload.config.theme.accentColor?.trim()
        if (accent) {
          document.documentElement.style.setProperty('--accent', accent)
        }
      } catch (err) {
        if (!active) return
        setBootError((err as Error).message || 'โหลดข้อมูลเริ่มต้นไม่สำเร็จ')
      }
    }
    void init()

    const unsubProgress = api?.onSyncProgress((ev) => setProgress(ev))
    const unsubGame = api?.onGameState((ev) => {
      if (ev.state === 'launching') {
        setGameRunning(true)
        setLastError('')
        setLastLaunchHint('กำลังเปิดตัวเกม Minecraft...')
      } else if (ev.state === 'running') {
        setGameRunning(true)
        setLastError('')
        setLastLaunchHint('เกม Minecraft เปิดอยู่ — เลือก Multiplayer เพื่อเข้าเซิร์ฟเวอร์')
      } else if (ev.state === 'exited') {
        setGameRunning(false)
        if (ev.crashed) {
          setLastLaunchHint('')
          const codeLabel = typeof ev.exitCode === 'number' ? ` (exit code ${ev.exitCode})` : ''
          setLastError(`เกม Minecraft ปิดตัวผิดปกติ${codeLabel} กด "แจ้งบั๊ก" เพื่อดู Log`)
        } else {
          setLastLaunchHint('')
        }
      }
    })
    const unsubUpdate = api?.onUpdateStatus((status) => {
      setUpdateStatus(status)
      if (status.downloaded && !prevUpdateDownloadedRef.current) {
        setUpdateBannerDismissed(false)
      }
      prevUpdateDownloadedRef.current = status.downloaded
    })

    const updateTimer = api
      ? window.setTimeout(() => {
          void api
            .checkForUpdate({ silent: true })
            .then((status) => {
              if (!active) return
              setUpdateStatus(status)
              if (status.downloaded && !prevUpdateDownloadedRef.current) {
                setUpdateBannerDismissed(false)
              }
              prevUpdateDownloadedRef.current = status.downloaded
            })
            .catch(() => undefined)
        }, 1200)
      : undefined

    return () => {
      active = false
      if (updateTimer !== undefined) window.clearTimeout(updateTimer)
      unsubProgress?.()
      unsubGame?.()
      unsubUpdate?.()
    }
  }, [api])

  useEffect(() => {
    const unbindBgm = bindAmbientAutoUnlock()
    return () => {
      unbindBgm()
      disposeAmbientMusic()
    }
  }, [])

  useEffect(() => {
    if (!data) return
    setAmbientMusicState({
      enabled: data.settings.bgmEnabled,
      volume: data.settings.bgmVolume,
      suspended: gameRunning
    })
  }, [data?.settings.bgmEnabled, data?.settings.bgmVolume, gameRunning])

  useEffect(() => {
    if (!data) return
    if (tab === 'mods') {
      setModsLoading(true)
      if (!api) {
        setMods([
          {
            fileName: 'fabric-api-0.92.6+1.20.1.jar',
            displayName: 'Fabric API',
            version: '0.92.6+1.20.1',
            sizeBytes: 2107873,
            modifiedAt: ''
          },
          {
            fileName: 'fancymenu_fabric_3.11.2_MC_1.20.1.jar',
            displayName: 'FancyMenu',
            version: '3.11.2',
            sizeBytes: 38546684,
            modifiedAt: ''
          },
          {
            fileName: 'konkrete_fabric_1.8.1_MC_1.20.1.jar',
            displayName: 'Konkrete',
            version: '1.8.1',
            sizeBytes: 892067,
            modifiedAt: ''
          },
          {
            fileName: 'melody_fabric_1.0.4_MC_1.20.1-1.20.4.jar',
            displayName: 'Melody',
            version: '1.0.3',
            sizeBytes: 39696,
            modifiedAt: ''
          }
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

  const copy = data ? getUiCopy(data.settings.language) : null
  const allowedStaff = (() => {
    if (!data) return false
    if (data.settings.staffTestMode) return true
    if (!data.player) return false
    const allowed = data.config.maintenance.allowedNames.map((n) => n.toLowerCase())
    return (
      allowed.includes(data.player.name.toLowerCase()) ||
      allowed.includes(data.player.uuid.toLowerCase())
    )
  })()
  const lockedByMaintenance = Boolean(data?.config.maintenance.enabled && !allowedStaff)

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
        setLastLaunchHint('กำลังเปิดตัวเกม Minecraft...')
      }, 1500)
      return
    }

    setBusy(true)
    try {
      const res = await api.syncAndPlay()
      if (res.status === 'launched') {
        playSuccessSound()
        setGameRunning(true)
        setLastLaunchHint('กำลังเปิดตัวเกม Minecraft...')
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
      } else if (res.status === 'account-required') {
        setAccountPrompt(res.message)
        setAccountModalOpen(true)
      } else if (res.status === 'game-running') {
        setGameRunning(true)
        setLastLaunchHint(res.message)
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
        packVersion: data?.settings.lastPackVersion || '1.0.0',
        runtimeSummary: 'MC 1.20.1 / fabric 0.16.9',
        playerName: data?.player?.name || 'Player',
        ramGb: data?.recommendedRamGb ?? 6,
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
      setCrashMessage(res.ok ? 'ส่งรายงานให้ทีมงานเรียบร้อยแล้ว' : res.error || 'ส่งไม่สำเร็จ')
    } catch (err) {
      setCrashOk(false)
      setCrashMessage((err as Error).message || 'ส่งรายงานไม่สำเร็จ')
    } finally {
      setCrashSending(false)
    }
  }

  const handleSwitchAccount = () => {
    setAccountPrompt('')
    setAccountModalOpen(true)
  }

  const handleSaveProfile = async (username: string): Promise<LinkUsernameResult> => {
    if (!api) {
      const clean = username.trim()
      if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
        return {
          ok: false,
          error: 'ชื่อตัวละครต้องยาว 3–16 ตัวอักษร (ใช้ได้เฉพาะ A-Z, 0-9 และ _)'
        }
      }
      const mockPlayer = {
        name: clean,
        uuid: '8667ba71-b85a-4004-af54-457a9734eed7',
        source: 'offline' as const
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              player: mockPlayer,
              settings: { ...prev.settings, manualPlayer: mockPlayer }
            }
          : prev
      )
      setAccountPrompt('')
      return { ok: true, player: mockPlayer }
    }

    const res = await api.setPlayerProfile(username)
    if (res.ok && res.player) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              player: res.player!,
              settings: { ...prev.settings, manualPlayer: res.player! }
            }
          : prev
      )
      setAccountPrompt('')
    }
    return res
  }

  const handleUnlinkManual = async () => {
    if (!api) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              player: null,
              settings: { ...prev.settings, manualPlayer: null }
            }
          : prev
      )
      return
    }
    const res = await api.unlinkManualPlayer()
    setData((prev) =>
      prev
        ? {
            ...prev,
            player: res.player,
            launcherDetected: res.launcherDetected,
            settings: { ...prev.settings, manualPlayer: null }
          }
        : prev
    )
  }

  return (
    <div className="surface-0 relative flex h-full w-full flex-col overflow-hidden">
      {bootError ? (
        <div className="surface-0 flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="font-display ink-1 text-lg font-medium">เปิดใช้งานไม่สำเร็จ</p>
          <p className="ink-err max-w-md text-xs">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary mt-2 h-9 rounded-[4px] px-4 text-xs font-semibold"
          >
            ลองใหม่
          </button>
        </div>
      ) : data && copy ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full w-full flex-col overflow-hidden"
        >
      <TopNavBar
        projectName={data.config.projectName}
        activeTab={tab}
        links={data.config.links}
        player={data.player}
        bgmEnabled={data.settings.bgmEnabled}
        copy={copy}
        onNavigate={setTab}
        onOpenExternal={handleOpenExternal}
        onToggleBgm={() =>
          void handleSaveSettings({
            ...data.settings,
            bgmEnabled: !data.settings.bgmEnabled
          })
        }
        onSwitchAccount={handleSwitchAccount}
        onControl={handleWindowControl}
      />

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

      <main className="flex min-h-0 flex-1 flex-col">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-0 flex-1 flex-col"
          >
            {tab === 'home' && (
              <HeroStage
                config={data.config}
                configFromCache={data.configFromCache}
                configWarning={data.configWarning}
                serverStatus={data.serverStatus}
                refreshing={refreshing}
                busy={busy}
                gameRunning={gameRunning}
                lockedByMaintenance={lockedByMaintenance}
                progress={progress}
                lastLaunchHint={lastLaunchHint}
                lastError={lastError}
                packVersion={data.settings.lastPackVersion}
                copy={copy}
                onRefresh={() => void handleRefresh()}
                onSyncAndPlay={() => void handleSyncAndPlay()}
                onOpenRepair={() => setTab('settings')}
                onOpenCrashReport={() => void handleOpenCrashReport()}
                onOpenExternal={handleOpenExternal}
              />
            )}

            {tab === 'mods' && (
              <ModsView
                mods={mods}
                loading={modsLoading}
                copy={copy}
                onOpenModsFolder={() => void api?.openModsFolder()}
                onRefreshMods={() => {
                  if (!api) return
                  setModsLoading(true)
                  void api
                    .listMods()
                    .then(setMods)
                    .finally(() => setModsLoading(false))
                }}
                onRevealModFile={(fileName) => void api?.revealModFile(fileName)}
              />
            )}

            {tab === 'screenshots' && (
              <ScreenshotsView
                screenshots={screenshots}
                loading={shotsLoading}
                copy={copy}
                onOpenFolder={() => void api?.openScreenshotsFolder()}
                onOpenFile={(fileName) => void api?.openScreenshot(fileName)}
                onRefresh={() => {
                  if (!api) return
                  setShotsLoading(true)
                  void api
                    .listScreenshots()
                    .then(setScreenshots)
                    .finally(() => setShotsLoading(false))
                }}
                onCopyImage={async (fileName) => (api ? api.copyScreenshot(fileName) : false)}
                onDeleteFile={async (fileName) => {
                  if (!api) return false
                  const ok = await api.deleteScreenshot(fileName)
                  if (ok) {
                    setScreenshots((prev) => prev.filter((s) => s.fileName !== fileName))
                  }
                  return ok
                }}
              />
            )}

            {tab === 'settings' && (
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
                onOpenGameFolder={() => void api?.openGameFolder()}
                onOpenSubFolder={(sub) => void api?.openSubFolder(sub)}
                onClearFastBootCache={async () => (api ? api.clearFastBootCache() : false)}
                onRepair={(resetSeed) => void handleRepair(resetSeed)}
                onCheckUpdate={() => void api?.checkForUpdate()}
                onInstallUpdate={() => void api?.installUpdate()}
                onOpenExternal={handleOpenExternal}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <AccountModal
        open={accountModalOpen}
        player={data.player}
        promptMessage={accountPrompt}
        copy={copy}
        onSaveProfile={handleSaveProfile}
        onUnlinkManual={handleUnlinkManual}
        onClose={() => {
          setAccountModalOpen(false)
          setAccountPrompt('')
        }}
      />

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
        </motion.div>
      ) : null}

      <AnimatePresence>
        {!bootError && !splashDone && (
          <StartupSplash
            ready={Boolean(data)}
            projectName={data?.config.projectName}
            onComplete={handleSplashComplete}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
