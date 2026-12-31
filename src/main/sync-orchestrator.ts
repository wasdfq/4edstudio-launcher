import os from 'node:os'
import path from 'node:path'
import { buildJavaArgs, calculateRecommendedRamGb, clampRamGb } from '../shared/ram'
import type {
  DetectedPlayer,
  LauncherSettings,
  PackManifest,
  RemoteConfig,
  SyncProgressEvent,
  SyncResult
} from '../shared/types'
import { PROFILE_ICON_DATA_URI } from './assets/profile-icon'
import { loadPackManifest, loadRemoteConfig } from './config-service'
import { ensureJavaRuntime } from './java-manager'
import { openOfficialLauncher } from './launcher-opener'
import { ensureMinecraftLoader } from './loader-installer'
import { syncPackFiles } from './mod-sync'
import { upsertPinnedServer } from './nbt-servers'
import { getLauncherPaths } from './paths'
import {
  detectActivePlayerName,
  isOfficialLauncherRunning,
  resolveEffectivePlayer,
  upsertMinecraftProfile
} from './profile-patcher'
import { loadSettings, saveSettings } from './settings-store'

export interface SyncDependencies {
  loadRemoteConfig: typeof loadRemoteConfig
  loadPackManifest: typeof loadPackManifest
  ensureJavaRuntime: typeof ensureJavaRuntime
  ensureMinecraftLoader: typeof ensureMinecraftLoader
  syncPackFiles: typeof syncPackFiles
  upsertPinnedServer: typeof upsertPinnedServer
  isOfficialLauncherRunning: typeof isOfficialLauncherRunning
  upsertMinecraftProfile: typeof upsertMinecraftProfile
  openOfficialLauncher: typeof openOfficialLauncher
  detectActivePlayerName: typeof detectActivePlayerName
  loadSettings: typeof loadSettings
  saveSettings: typeof saveSettings
}

const defaultDeps: SyncDependencies = {
  loadRemoteConfig,
  loadPackManifest,
  ensureJavaRuntime,
  ensureMinecraftLoader,
  syncPackFiles,
  upsertPinnedServer,
  isOfficialLauncherRunning,
  upsertMinecraftProfile,
  openOfficialLauncher,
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

    // Fetch pack manifest
    let manifest: PackManifest
    try {
      manifest = await deps.loadPackManifest(config.manifestUrl)
    } catch (err) {
      const msg = formatSyncErrorMessage(err)
      emit({ stage: 'error', percent: 0, message: msg })
      return { status: 'error', message: msg }
    }

    // Check Official Minecraft Launcher process guard early for Sync & Play
    if (!repair && (await deps.isOfficialLauncherRunning())) {
      const msg =
        'ตรวจพบว่า Minecraft Launcher ของแท้กำลังเปิดอยู่ กรุณาปิดก่อนเพื่อให้ระบบเพิ่มโปรไฟล์ Project 4Edstudio ได้อย่างปลอดภัย'
      emit({ stage: 'error', percent: 0, message: msg })
      return { status: 'launcher-running', message: msg }
    }

    // Stage: Java Runtime
    emit({
      stage: 'java',
      percent: 15,
      message: `กำลังเตรียม Java ${config.runtime.javaVersion}...`
    })
    const javaRuntime = await deps.ensureJavaRuntime({
      javaVersion: config.runtime.javaVersion,
      runtimesDir: paths.runtimesDir,
      onProgress: (pct, message) => {
        emit({
          stage: 'java',
          percent: Math.round(12 + (pct / 100) * 18),
          message
        })
      }
    })

    // Stage: Vanilla + Mod Loader (skipped on repair-only unless missing)
    let versionId = settings.lastInstalledVersionId
    if (!repair) {
      emit({
        stage: 'loader',
        percent: 32,
        message: `กำลังตรวจสอบ Minecraft ${config.runtime.minecraftVersion} (${config.runtime.modLoader})...`
      })
      const installed = await deps.ensureMinecraftLoader({
        minecraftDir: paths.minecraftDir,
        runtime: config.runtime,
        javaExec: javaRuntime.javaExec,
        onProgress: (message, pct = 50) => {
          emit({
            stage: 'loader',
            percent: Math.round(32 + (pct / 100) * 23),
            message
          })
        }
      })
      versionId = installed.versionId
    }

    // Stage: Mod & Config Sync
    emit({
      stage: 'mods',
      percent: 58,
      message: repair
        ? `กำลังซ่อมแซมไฟล์มอดแพ็ก v${manifest.packVersion}...`
        : `กำลังซิงก์มอดแพ็ก v${manifest.packVersion}...`
    })
    const syncRes = await deps.syncPackFiles({
      gameDir: paths.gameDir,
      manifest,
      repair,
      resetSeedConfigs,
      onProgress: (p) => {
        const ratio = p.total > 0 ? p.current / p.total : 1
        emit({
          stage: 'mods',
          percent: Math.round(58 + ratio * 27),
          message: `กำลังโหลดมอด ${p.current}/${p.total}`,
          detail: p.file,
          filesDone: p.current,
          filesTotal: p.total,
          speedBytesPerSec: p.speedBytesPerSec
        })
      }
    })

    // Stage: Pin server in servers.dat
    if (config.server.pinToServerList) {
      emit({
        stage: 'servers',
        percent: 88,
        message: `กำลังตั้งค่า IP เซิร์ฟเวอร์ ${config.server.host}...`
      })
      await deps.upsertPinnedServer(path.join(paths.gameDir, 'servers.dat'), {
        name: config.server.name,
        host: config.server.host,
        port: config.server.port
      })
    }

    if (repair) {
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

    // Double-check process guard right before patching launcher_profiles.json
    if (await deps.isOfficialLauncherRunning()) {
      const msg =
        'Minecraft Launcher ของแท้ยังเปิดอยู่ กรุณาปิดก่อนเพื่อให้ระบบบันทึกโปรไฟล์ได้'
      emit({ stage: 'error', percent: 0, message: msg })
      return { status: 'launcher-running', message: msg }
    }

    // Stage: Patch Official launcher_profiles.json
    const totalMem = os.totalmem()
    const ramGb =
      settings.ramGb === 'auto'
        ? calculateRecommendedRamGb(totalMem)
        : clampRamGb(settings.ramGb, totalMem)

    emit({
      stage: 'profile',
      percent: 93,
      message: `กำลังอัปเดตโปรไฟล์ ${config.projectName} (${ramGb} GB RAM)...`
    })
    const resolvedJavaArgs = settings.customJvmArgs.trim() || buildJavaArgs(ramGb)
    await deps.upsertMinecraftProfile(paths.profilesJsonPath, {
      name: config.projectName,
      versionId,
      gameDir: paths.gameDir,
      javaDir: javaRuntime.javawExec,
      javaArgs: resolvedJavaArgs,
      iconDataUri: PROFILE_ICON_DATA_URI
    })

    await deps.saveSettings(initialPaths.settingsFile, {
      ...settings,
      lastPackVersion: manifest.packVersion,
      lastInstalledVersionId: versionId
    })

    // Stage: Launch Official Minecraft Launcher
    emit({
      stage: 'launching',
      percent: 97,
      message: 'กำลังเปิด Minecraft Launcher ของแท้...'
    })
    const openRes = await deps.openOfficialLauncher(process.platform, settings.customLauncherPath)
    if (!openRes.launched) {
      const msg =
        openRes.error ||
        'อัปเดตมอดและโปรไฟล์เรียบร้อยแล้ว แต่ไม่สามารถเปิด Minecraft Launcher อัตโนมัติได้ กรุณาเปิดแอปเอง'
      emit({ stage: 'error', percent: 100, message: msg })
      return { status: 'error', message: msg }
    }

    emit({
      stage: 'done',
      percent: 100,
      message: `เปิด Minecraft Launcher แล้ว — กด Play ที่โปรไฟล์ ${config.projectName} ได้เลย!`
    })

    return {
      status: 'launched',
      versionId,
      packVersion: manifest.packVersion,
      downloadedCount: syncRes.downloaded.length,
      deletedCount: syncRes.deleted.length,
      launchMethod: openRes.method
    }
  } catch (err) {
    const msg = formatSyncErrorMessage(err)
    emit({ stage: 'error', percent: 0, message: msg })
    return { status: 'error', message: msg }
  }
}
