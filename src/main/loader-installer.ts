import { execFile } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { Version, type ResolvedLibrary, type ResolvedVersion } from '@xmcl/core'
import {
  getFabricLoaderArtifact,
  getForgeVersionList,
  getLoaderArtifactListFor,
  getVersionList,
  installFabric,
  installForge,
  installResolvedLibraries,
  installVersion
} from '@xmcl/installer'
import type { RuntimeConfig } from '../shared/types'

const execFileAsync = promisify(execFile)

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export async function retryAsync<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1200,
  sleepFn: (ms: number) => Promise<void> = defaultSleep
): Promise<T> {
  const attempts = Math.max(1, maxAttempts)
  let lastError: unknown
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn()
    } catch (err) {
      lastError = err
      if (attempt < attempts) {
        await sleepFn(baseDelayMs * attempt)
      }
    }
  }
  throw lastError
}

export interface InstallLibrariesBatchOptions {
  batchSize?: number
  maxAttempts?: number
  onProgress?: (message: string, percent?: number) => void
  installBatch?: (libs: ResolvedLibrary[], mcDir: string) => Promise<void>
  sleep?: (ms: number) => Promise<void>
}

/**
 * Installs resolved Minecraft/loader libraries in small sequential batches with retries.
 * Vanilla assets (~3,500 files) are intentionally left to the Official Minecraft Launcher
 * on Play, avoiding @xmcl/installer's unthrottled asset download storm (DownloadAggregateError).
 */
export async function installLibrariesInBatches(
  resolved: Pick<ResolvedVersion, 'libraries' | 'minecraftDirectory'>,
  opts?: InstallLibrariesBatchOptions
): Promise<void> {
  const batchSize = Math.max(1, opts?.batchSize ?? 6)
  const maxAttempts = Math.max(1, opts?.maxAttempts ?? 3)
  const installBatch =
    opts?.installBatch ?? ((libs, mcDir) => installResolvedLibraries(libs, mcDir))
  const total = resolved.libraries.length

  if (total === 0) {
    opts?.onProgress?.('ตรวจสอบไลบรารีเรียบร้อย', 98)
    return
  }

  for (let i = 0; i < total; i += batchSize) {
    const slice = resolved.libraries.slice(i, i + batchSize)
    await retryAsync(
      () => installBatch(slice, resolved.minecraftDirectory),
      maxAttempts,
      1200,
      opts?.sleep
    )
    const done = Math.min(i + slice.length, total)
    const pct = Math.round(78 + (done / total) * 20)
    opts?.onProgress?.(`กำลังตรวจสอบไลบรารี (${done}/${total})...`, pct)
  }
}

export interface EnsureLoaderOptions {
  minecraftDir: string
  runtime: RuntimeConfig
  javaExec: string
  onProgress?: (message: string, percent?: number) => void
}

async function fileExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

async function versionJsonExists(minecraftDir: string, versionId: string): Promise<boolean> {
  return fileExists(path.join(minecraftDir, 'versions', versionId, `${versionId}.json`))
}

async function vanillaComplete(minecraftDir: string, versionId: string): Promise<boolean> {
  const dir = path.join(minecraftDir, 'versions', versionId)
  return (await fileExists(path.join(dir, `${versionId}.json`))) &&
    (await fileExists(path.join(dir, `${versionId}.jar`)))
}

async function ensureVanillaBase(
  minecraftDir: string,
  mcVersion: string,
  onProgress?: (message: string, percent?: number) => void
): Promise<void> {
  if (await vanillaComplete(minecraftDir, mcVersion)) {
    onProgress?.(`พบ Minecraft ${mcVersion} ในเครื่องแล้ว`, 40)
    return
  }

  onProgress?.(`กำลังค้นหา Minecraft ${mcVersion}...`, 15)
  const list = await retryAsync(() => getVersionList(), 2)
  const meta = list.versions.find((v) => v.id === mcVersion)
  if (!meta) {
    throw new Error(`ไม่พบ Minecraft เวอร์ชัน ${mcVersion} บนเซิร์ฟเวอร์ Mojang`)
  }

  onProgress?.(`กำลังดาวน์โหลดและติดตั้ง Minecraft ${mcVersion}...`, 25)
  await retryAsync(() => installVersion(meta, minecraftDir, { side: 'client' }), 3)
  onProgress?.(`ติดตั้ง Minecraft ${mcVersion} เรียบร้อย`, 55)
}

async function resolveFabricLoaderVersion(mcVersion: string, requested: string): Promise<string> {
  if (requested.trim()) return requested.trim()
  const loaders = await getLoaderArtifactListFor(mcVersion)
  const stable = loaders.find((l) => l.loader.stable) ?? loaders[0]
  if (!stable) {
    throw new Error(`ไม่พบ Fabric Loader ที่รองรับ Minecraft ${mcVersion}`)
  }
  return stable.loader.version
}

async function resolveForgeVersion(mcVersion: string, requested: string): Promise<string> {
  if (requested.trim()) return requested.trim()
  const list = await getForgeVersionList({ minecraft: mcVersion })
  const recommended =
    list.versions.find((v) => v.type === 'recommended') ??
    list.versions.find((v) => v.type === 'latest') ??
    list.versions[0]
  if (!recommended) {
    throw new Error(`ไม่พบ Forge สำหรับ Minecraft ${mcVersion}`)
  }
  return recommended.version
}

/**
 * Installs any NeoForge version (including modern 1.20.4+ / 1.21.1+ versions without hyphens)
 * directly using the official NeoForge installer JAR `--installClient`.
 */
async function installNeoForgeOfficial(
  minecraftDir: string,
  neoForgeVersion: string,
  javaExec: string,
  onProgress?: (message: string, percent?: number) => void
): Promise<string> {
  const installerUrl = `https://maven.neoforged.net/releases/net/neoforged/neoforge/${encodeURIComponent(
    neoForgeVersion
  )}/neoforge-${encodeURIComponent(neoForgeVersion)}-installer.jar`

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-neoforge-'))
  const installerJar = path.join(tmpDir, `neoforge-${neoForgeVersion}-installer.jar`)

  try {
    onProgress?.(`กำลังดาวน์โหลดตัวติดตั้ง NeoForge ${neoForgeVersion}...`, 62)
    const res = await fetch(installerUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(120_000)
    })
    if (!res.ok || !res.body) {
      throw new Error(`ดาวน์โหลด NeoForge ${neoForgeVersion} ไม่สำเร็จ (HTTP ${res.status})`)
    }

    const nodeStream = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0])
    await pipeline(nodeStream, createWriteStream(installerJar))

    onProgress?.(`กำลังรันตัวติดตั้ง NeoForge ${neoForgeVersion}...`, 74)
    await execFileAsync(javaExec, ['-jar', installerJar, '--installClient', minecraftDir], {
      windowsHide: true,
      timeout: 300_000
    })

    return `neoforge-${neoForgeVersion}`
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

export async function ensureMinecraftLoader(
  opts: EnsureLoaderOptions
): Promise<{ versionId: string }> {
  const { minecraftDir, runtime, javaExec, onProgress } = opts
  const { minecraftVersion, modLoader, loaderVersion } = runtime

  await fs.mkdir(minecraftDir, { recursive: true })
  await ensureVanillaBase(minecraftDir, minecraftVersion, onProgress)

  let versionId: string

  if (modLoader === 'vanilla') {
    versionId = minecraftVersion
    const resolved = await Version.parse(minecraftDir, versionId)
    onProgress?.(`กำลังตรวจสอบไลบรารี Minecraft ${minecraftVersion}...`, 78)
    await installLibrariesInBatches(resolved, { onProgress })
  } else if (modLoader === 'fabric') {
    const resolvedLoaderVer = await resolveFabricLoaderVersion(minecraftVersion, loaderVersion)
    const expectedId = `fabric-loader-${resolvedLoaderVer}-${minecraftVersion}`

    if (await versionJsonExists(minecraftDir, expectedId)) {
      versionId = expectedId
      onProgress?.(`พบ Fabric ${resolvedLoaderVer} พร้อมใช้งาน`, 70)
    } else {
      onProgress?.(`กำลังติดตั้ง Fabric Loader ${resolvedLoaderVer}...`, 65)
      const artifact = await retryAsync(
        () => getFabricLoaderArtifact(minecraftVersion, resolvedLoaderVer),
        2
      )
      versionId = await installFabric(artifact, minecraftDir, {
        side: 'client',
        versionId: expectedId
      })
    }

    onProgress?.(`กำลังตรวจสอบไลบรารีของ Fabric...`, 78)
    const resolved = await Version.parse(minecraftDir, versionId)
    await installLibrariesInBatches(resolved, { onProgress })
  } else if (modLoader === 'forge') {
    const resolvedForgeVer = await resolveForgeVersion(minecraftVersion, loaderVersion)
    const expectedId = `${minecraftVersion}-forge-${resolvedForgeVer}`
    if (await versionJsonExists(minecraftDir, expectedId)) {
      versionId = expectedId
      onProgress?.(`พบ Forge ${resolvedForgeVer} พร้อมใช้งาน`, 70)
    } else {
      onProgress?.(`กำลังติดตั้ง Forge ${resolvedForgeVer}...`, 65)
      versionId = await retryAsync(
        () =>
          installForge(
            { mcversion: minecraftVersion, version: resolvedForgeVer },
            minecraftDir,
            { side: 'client', java: javaExec }
          ),
        2
      )
    }

    onProgress?.(`กำลังตรวจสอบไลบรารีของ Forge...`, 78)
    const resolved = await Version.parse(minecraftDir, versionId)
    await installLibrariesInBatches(resolved, { onProgress })
  } else if (modLoader === 'neoforge') {
    const ver = loaderVersion.trim()
    if (!ver) {
      throw new Error('กรุณาระบุ runtime.loaderVersion สำหรับ NeoForge ใน config.json')
    }
    const expectedId = `neoforge-${ver}`
    if (await versionJsonExists(minecraftDir, expectedId)) {
      versionId = expectedId
      onProgress?.(`พบ NeoForge ${ver} พร้อมใช้งาน`, 70)
    } else {
      versionId = await installNeoForgeOfficial(minecraftDir, ver, javaExec, onProgress)
    }

    onProgress?.(`กำลังตรวจสอบไลบรารีของ NeoForge...`, 78)
    const resolved = await Version.parse(minecraftDir, versionId)
    await installLibrariesInBatches(resolved, { onProgress })
  } else {
    throw new Error(`ไม่รองรับตัวรันมอด: ${String(modLoader)}`)
  }

  if (!(await versionJsonExists(minecraftDir, versionId))) {
    throw new Error(`ติดตั้งแล้วแต่ไม่พบไฟล์ versions/${versionId}/${versionId}.json`)
  }

  onProgress?.(`ติดตั้ง ${modLoader.toUpperCase()} (${versionId}) เรียบร้อย`, 100)
  return { versionId }
}
