import os from 'node:os'
import path from 'node:path'
import { Version } from '@xmcl/core'
import { buildJavaArgs, calculateRecommendedRamGb, clampRamGb } from '../shared/ram'
import type {
  DetectedPlayer,
  LauncherSettings,
  PackManifest,
  RemoteConfig,
  SyncProgressEvent,
  SyncResult
} from '../shared/types'
import { loadPackManifest, loadRemoteConfig } from './config-service'
import type { DirectLaunchOptions } from './direct-launcher'
import {
  canUseFastBoot,
  clearFastBootCache,
  computeManifestFingerprint,
  computeRuntimeKey,
  computeServerKey,
  writeFastBootCache
} from './fast-boot'
import { ensureJavaRuntime } from './java-manager'
import { ensureMinecraftAssets, ensureMinecraftLoader } from './loader-installer'
import { syncPackFiles } from './mod-sync'
import { upsertPinnedServer } from './nbt-servers'
import { getLauncherPaths } from './paths'
import {
  detectActivePlayerName,
  resolveEffectivePlayer
} from './profile-patcher'
import { loadSettings, saveSettings } from './settings-store'

export interface SyncDependencies {
  loadRemoteConfig: typeof loadRemoteConfig
  loadPackManifest: typeof loadPackManifest
  ensureJavaRuntime: typeof ensureJavaRuntime
  ensureMinecraftLoader: typeof ensureMinecraftLoader
  ensureMinecraftAssets: typeof ensureMinecraftAssets
  parseVersion: typeof Version.parse
  syncPackFiles: typeof syncPackFiles
  upsertPinnedServer: typeof upsertPinnedServer
  canUseFastBoot: typeof canUseFastBoot
  writeFastBootCache: typeof writeFastBootCache
  clearFastBootCache: typeof clearFastBootCache
  isGameRunning: () => boolean
  launchDirectGame: (opts: Omit<DirectLaunchOptions, 'onStateChange'>) => Promise<{ pid: number }>
  detectActivePlayerName: typeof detectActivePlayerName
  loadSettings: typeof loadSettings
  saveSettings: typeof saveSettings
}

const defaultDeps: SyncDependencies = {
  loadRemoteConfig,
  loadPackManifest,
  ensureJavaRuntime,
  ensureMinecraftLoader,
  ensureMinecraftAssets,
  parseVersion: Version.parse,
  syncPackFiles,
  upsertPinnedServer,
  canUseFastBoot,
  writeFastBootCache,
  clearFastBootCache,
  isGameRunning: () => false,
  launchDirectGame: async () => {
    throw new Error('Direct game launcher is not configured')
  },
  detectActivePlayerName,
  loadSettings,
  saveSettings
}

export function formatSyncErrorMessage(err: unknown): string {
  const raw = (err instanceof Error ? err.message : String(err ?? '')).trim()
  if (!raw) {
    return 'เกิดข้อผิดพลาดที่ไม่คาดคิด'
  }
  if (
    /DownloadAggregateError|Errors during install|ECONNRESET|ETIMEDOUT|ENOTFOUND|HeadersTimeoutError|BodyTimeoutError|ConnectTimeoutError|SocketError|fetch failed/i.test(
      raw
    )
  ) {
    return 'ดาวน์โหลดไฟล์เกมไม่สำเร็จ (การเชื่อมต่อเซิร์ฟเวอร์ Mojang/เครือข่ายขัดข้องชั่วคราว) กรุณาตรวจสอบอินเทอร์เน็ตแล้วกด Sync & Play อีกครั้ง'
  }
  const withoutStack = raw.replace(/\s+at\s+\S+.*$/s, '').trim()
  const firstLine = withoutStack.split(/\r?\n/)[0]?.trim() || withoutStack
  if (firstLine.length > 220) {
    return `${firstLine.slice(0, 219)}…`
  }
  return firstLine
}

export function isPlayerAllowedDuringMaintenance(
  config: RemoteConfig,
  player: DetectedPlayer | null,
  staffTestMode: boolean
): boolean {
  if (!config.maintenance.enabled) return true
  if (staffTestMode) return true
  if (!player) return false
  const allowedLower = config.maintenance.allowedNames.map((n) => n.trim().toLowerCase())
  return (
    allowedLower.includes(player.name.toLowerCase()) ||
    (Boolean(player.uuid) && allowedLower.includes(player.uuid.toLowerCase()))
  )
}

export interface RunSyncOptions {
  userDataDir: string
  remoteConfigUrl: string
  appVersion?: string
  repair?: boolean
  resetSeedConfigs?: boolean
  onProgress?: (event: SyncProgressEvent) => void
  deps?: Partial<SyncDependencies>
}

export async function runSyncPipeline(opts: RunSyncOptions): Promise<SyncResult> {
  const deps: SyncDependencies = { ...defaultDeps, ...opts.deps }
  const repair = Boolean(opts.repair)
  const resetSeedConfigs = Boolean(opts.resetSeedConfigs)

  const emit = (event: SyncProgressEvent) => {
    opts.onProgress?.(event)
  }

  try {
    emit({
      stage: 'checking',
      percent: 5,
      message: repair ? 'กำลังตรวจสอบไฟล์เกมและรายการอัปเดต...' : 'กำลังดึงข้อมูลอัปเดตล่าสุด...'
    })

    const initialPaths = getLauncherPaths(opts.userDataDir)
    const settings: LauncherSettings = await deps.loadSettings(initialPaths.settingsFile)
    const paths = getLauncherPaths(opts.userDataDir, settings.customMinecraftDir)

    const { config } = await deps.loadRemoteConfig(opts.remoteConfigUrl, paths.configCacheFile)
    const officialPlayer = await deps.detectActivePlayerName(paths.accountsJsonPath)
    const player = resolveEffectivePlayer(officialPlayer, settings.manualPlayer)

    if (!repair && !isPlayerAllowedDuringMaintenance(config, player, settings.staffTestMode)) {
      const msg =
        config.maintenance.message.trim() ||
        'เซิร์ฟเวอร์กำลังปิดปรับปรุงชั่วคราว กรุณารอติดตามประกาศจากทีมงาน 4Edstudio'
      emit({ stage: 'error', percent: 0, message: msg })
      return { status: 'maintenance', message: msg }
    }

    if (!repair && !player) {
      const msg = 'กรุณาตั้งชื่อตัวละครก่อนเริ่มเกม'
      emit({ stage: 'idle', percent: 0, message: msg })
      return { status: 'account-required', message: msg }
    }

    if (!repair && deps.isGameRunning()) {
      const msg = 'เกม Minecraft กำลังเปิดอยู่แล้ว'
      emit({ stage: 'error', percent: 0, message: msg })
      return { status: 'game-running', message: msg }
    }

    // Fetch pack manifest
    let manifest: PackManifest
    try {
      manifest = await deps.loadPackManifest(config.manifestUrl)
    } catch (err) {
      const msg = formatSyncErrorMessage(err)
      emit({ stage: 'error', percent: 0, message: msg })
      return { status: 'error', message: msg }
    }

    // Stage: Java Runtime
    emit({
      stage: 'java',
      percent: 12,
      message: `กำลังเตรียม Java ${config.runtime.javaVersion}...`
    })
    const javaRuntime = await deps.ensureJavaRuntime({
      javaVersion: config.runtime.javaVersion,
      runtimesDir: paths.runtimesDir,
      onProgress: (pct, message) => {
        emit({
          stage: 'java',
          percent: Math.round(12 + (pct / 100) * 16),
          message
        })
      }
    })

    // Stage: Fast-Boot check (instant skip when runtime, manifest, and files already match)
    let versionId = settings.lastInstalledVersionId
    let usedFastBoot = false
    let serverReady = false
    let syncRes = {
      downloaded: [] as string[],
      skipped: [] as string[],
      deleted: [] as string[]
    }

    if (!repair) {
      const fastBootCheck = await deps.canUseFastBoot({
        cacheFile: paths.fastBootCacheFile,
        gameDir: paths.gameDir,
        minecraftDir: paths.minecraftDir,
        javaExec: javaRuntime.javaExec,
        runtime: config.runtime,
        manifest,
        server: config.server
      })
      if (fastBootCheck.hit) {
        usedFastBoot = true
        versionId = fastBootCheck.versionId
        serverReady = fastBootCheck.serverReady
        emit({
          stage: 'mods',
          percent: 88,
          message: 'Fast-Boot: ไฟล์เกมพร้อมแล้ว กำลังเปิดเกมทันที...'
        })
      }
    }

    if (!usedFastBoot) {
      // Stage: Vanilla + Mod Loader + Batched Libraries
      if (!repair) {
        emit({
          stage: 'loader',
          percent: 30,
          message: `กำลังตรวจสอบ Minecraft ${config.runtime.minecraftVersion} (${config.runtime.modLoader})...`
        })
        const installed = await deps.ensureMinecraftLoader({
          minecraftDir: paths.minecraftDir,
          runtime: config.runtime,
          javaExec: javaRuntime.javaExec,
          onProgress: (message, pct = 50) => {
            emit({
              stage: 'loader',
              percent: Math.round(30 + (pct / 100) * 20),
              message
            })
          }
        })
        versionId = installed.versionId

        // Stage: Throttled Vanilla Assets (fast skip when cached)
        emit({
          stage: 'assets',
          percent: 52,
          message: 'กำลังตรวจสอบไฟล์เสียงและทรัพยากรเกม...'
        })
        const resolved = await deps.parseVersion(paths.minecraftDir, versionId)
        await deps.ensureMinecraftAssets(resolved, {
          onProgress: (message, pct = 50) => {
            emit({
              stage: 'assets',
              percent: Math.round(52 + (pct / 100) * 16),
              message
            })
          }
        })
      }

      // Stage: Mod & Config Sync
      emit({
        stage: 'mods',
        percent: 70,
        message: repair
          ? `กำลังซ่อมแซมไฟล์มอดแพ็ก v${manifest.packVersion}...`
          : `กำลังซิงก์มอดแพ็ก v${manifest.packVersion}...`
      })
      syncRes = await deps.syncPackFiles({
        gameDir: paths.gameDir,
        manifest,
        repair,
        resetSeedConfigs,
        onProgress: (p) => {
          const ratio = p.total > 0 ? p.current / p.total : 1
          emit({
            stage: 'mods',
            percent: Math.round(70 + ratio * 18),
            message: `กำลังโหลดมอด ${p.current}/${p.total}`,
            detail: p.file,
            filesDone: p.current,
            filesTotal: p.total,
            speedBytesPerSec: p.speedBytesPerSec
          })
        }
      })
    }

    // Stage: Pin server in servers.dat
    if (config.server.pinToServerList && (!usedFastBoot || !serverReady)) {
      emit({
        stage: 'servers',
        percent: 90,
        message: `กำลังตั้งค่า IP เซิร์ฟเวอร์ ${config.server.host}...`
      })
      await deps.upsertPinnedServer(path.join(paths.gameDir, 'servers.dat'), {
        name: config.server.name,
        host: config.server.host,
        port: config.server.port
      })
    }

    if (repair) {
      await deps.clearFastBootCache(paths.fastBootCacheFile)
      await deps.saveSettings(initialPaths.settingsFile, {
        ...settings,
        lastPackVersion: manifest.packVersion
      })
      emit({
        stage: 'done',
        percent: 100,
        message: `ซ่อมแซมไฟล์เสร็จเรียบร้อย (โหลดใหม่ ${syncRes.downloaded.length} ไฟล์)`
      })
      return {
        status: 'repaired',
        packVersion: manifest.packVersion,
        downloadedCount: syncRes.downloaded.length,
        deletedCount: syncRes.deleted.length
      }
    }

    // Stage: Direct Launch Minecraft to normal Main Menu
    const totalMem = os.totalmem()
    const ramGb =
      settings.ramGb === 'auto'
        ? calculateRecommendedRamGb(totalMem)
        : clampRamGb(settings.ramGb, totalMem)
    const resolvedJavaArgs = settings.customJvmArgs.trim() || buildJavaArgs(ramGb)

    await deps.saveSettings(initialPaths.settingsFile, {
      ...settings,
      lastPackVersion: manifest.packVersion,
      lastInstalledVersionId: versionId
    })

    emit({
      stage: 'launching',
      percent: 95,
      message: `กำลังเปิดตัวเกม Minecraft (${ramGb} GB RAM)...`
    })

    try {
      await deps.launchDirectGame({
        versionId,
        gameDir: paths.gameDir,
        minecraftDir: paths.minecraftDir,
        javaExec: javaRuntime.javaExec,
        jvmArgs: resolvedJavaArgs,
        player: player!,
        launcherName: config.projectName,
        launcherVersion: opts.appVersion || '1.0.0',
        closeOnLaunch: settings.closeOnLaunch
      })
    } catch (err) {
      if (usedFastBoot) {
        await deps.clearFastBootCache(paths.fastBootCacheFile)
      }
      throw err
    }

    if (!usedFastBoot || (config.server.pinToServerList && !serverReady)) {
      await deps
        .writeFastBootCache(paths.fastBootCacheFile, {
          runtimeKey: computeRuntimeKey(config.runtime),
          manifestFingerprint: computeManifestFingerprint(manifest),
          packVersion: manifest.packVersion,
          versionId,
          minecraftDir: paths.minecraftDir,
          gameDir: paths.gameDir,
          javaExec: javaRuntime.javaExec,
          serverKey: computeServerKey(config.server)
        })
        .catch(() => undefined)
    }

    emit({
      stage: 'done',
      percent: 100,
      message: 'เปิดตัวเกม Minecraft เรียบร้อยแล้ว!'
    })

    return {
      status: 'launched',
      versionId,
      packVersion: manifest.packVersion,
      downloadedCount: syncRes.downloaded.length,
      deletedCount: syncRes.deleted.length,
      launchMethod: 'direct',
      fastBoot: usedFastBoot
    }
  } catch (err) {
    const msg = formatSyncErrorMessage(err)
    emit({ stage: 'error', percent: 0, message: msg })
    return { status: 'error', message: msg }
  }
}
