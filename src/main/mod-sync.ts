import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import {
  DEFAULT_PRESERVED_PATHS,
  assertSafeRelativePath,
  resolveSafeChildPath
} from '../shared/schemas'
import type { PackManifest } from '../shared/types'

export async function computeFileSha256(filePath: string): Promise<string> {
  const hash = createHash('sha256')
  const stream = createReadStream(filePath)
  for await (const chunk of stream) {
    hash.update(chunk as Buffer)
  }
  return hash.digest('hex')
}

async function fileExists(target: string): Promise<boolean> {
  try {
    const stat = await fs.stat(target)
    return stat.isFile()
  } catch {
    return false
  }
}

async function defaultDownloadFile(url: string, destPath: string): Promise<void> {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60_000) })
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${url}`)
  }
  await fs.mkdir(path.dirname(destPath), { recursive: true })
  const nodeStream = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0])
  await pipeline(nodeStream, createWriteStream(destPath))
}

async function listFilesRecursive(dir: string, rootBase: string): Promise<string[]> {
  const results: string[] = []
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }

  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const nested = await listFilesRecursive(full, rootBase)
      results.push(...nested)
    } else if (entry.isFile()) {
      const rel = path.relative(rootBase, full).replace(/\\/g, '/')
      results.push(rel)
    }
  }
  return results
}

function isPathPreserved(relPath: string, preservedPaths: string[]): boolean {
  const lower = relPath.toLowerCase()
  for (const raw of preservedPaths) {
    const clean = raw.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
    if (!clean) continue
    if (lower === clean || lower.startsWith(`${clean}/`)) {
      return true
    }
  }
  return false
}

export interface SyncPackOptions {
  gameDir: string
  manifest: PackManifest
  repair?: boolean
  resetSeedConfigs?: boolean
  concurrency?: number
  maxRetries?: number
  retryDelayMs?: number
  downloadFile?: (url: string, destPath: string) => Promise<void>
  onProgress?: (info: {
    current: number
    total: number
    file: string
    bytesDownloaded: number
    bytesTotal: number
    speedBytesPerSec: number
  }) => void
}

export interface SyncPackResult {
  downloaded: string[]
  skipped: string[]
  deleted: string[]
}

export async function syncPackFiles(opts: SyncPackOptions): Promise<SyncPackResult> {
  const {
    gameDir,
    manifest,
    repair = false,
    resetSeedConfigs = false,
    concurrency = 5,
    maxRetries = 3,
    retryDelayMs = 250,
    downloadFile = defaultDownloadFile,
    onProgress
  } = opts

  await fs.mkdir(gameDir, { recursive: true })

  // Pre-validate every entry path BEFORE any disk writes or deletes
  const validatedEntries = manifest.files.map((entry) => ({
    ...entry,
    safeRel: assertSafeRelativePath(entry.path),
    destPath: resolveSafeChildPath(gameDir, entry.path)
  }))

  const safeManagedDirs = manifest.managedDirs.map((dir) => ({
    rel: assertSafeRelativePath(dir),
    abs: resolveSafeChildPath(gameDir, dir)
  }))

  const preserved = Array.from(
    new Set([...DEFAULT_PRESERVED_PATHS, ...manifest.preservedPaths.map(assertSafeRelativePath)])
  )

  const totalBytes = validatedEntries.reduce((sum, e) => sum + Math.max(0, e.size), 0)
  let bytesCompleted = 0
  let actualDownloadedBytes = 0
  let completedCount = 0
  const downloadStartedAt = Date.now()
  const getSpeed = () => {
    const elapsedSec = Math.max(0.05, (Date.now() - downloadStartedAt) / 1000)
    return actualDownloadedBytes > 0 ? actualDownloadedBytes / elapsedSec : 0
  }

  const downloaded: string[] = []
  const skipped: string[] = []
  const toDownload: typeof validatedEntries = []

  for (const entry of validatedEntries) {
    // Strictly guard player-owned preservedPaths from overwrite as well as pruning
    if (isPathPreserved(entry.safeRel, preserved)) {
      skipped.push(entry.safeRel)
      completedCount += 1
      bytesCompleted += Math.max(0, entry.size)
      onProgress?.({
        current: completedCount,
        total: validatedEntries.length,
        file: entry.safeRel,
        bytesDownloaded: bytesCompleted,
        bytesTotal: totalBytes,
        speedBytesPerSec: 0
      })
      continue
    }

    const exists = await fileExists(entry.destPath)

    if (entry.policy === 'seed-once') {
      if (exists && !(repair && resetSeedConfigs)) {
        skipped.push(entry.safeRel)
        completedCount += 1
        bytesCompleted += Math.max(0, entry.size)
        onProgress?.({
          current: completedCount,
          total: validatedEntries.length,
          file: entry.safeRel,
          bytesDownloaded: bytesCompleted,
          bytesTotal: totalBytes,
          speedBytesPerSec: 0
        })
        continue
      }
      toDownload.push(entry)
      continue
    }

    // policy === 'sync'
    if (exists) {
      try {
        const localSha = await computeFileSha256(entry.destPath)
        if (localSha.toLowerCase() === entry.sha256.toLowerCase()) {
          skipped.push(entry.safeRel)
          completedCount += 1
          bytesCompleted += Math.max(0, entry.size)
          onProgress?.({
            current: completedCount,
            total: validatedEntries.length,
            file: entry.safeRel,
            bytesDownloaded: bytesCompleted,
            bytesTotal: totalBytes,
            speedBytesPerSec: 0
          })
          continue
        }
      } catch {
        // Re-download if hash check fails
      }
    }

    toDownload.push(entry)
  }

  // Concurrent download worker pool with SHA-256 verification and retry backoff
  let cursor = 0
  const workerCount = Math.max(1, Math.min(concurrency, toDownload.length))

  const runWorker = async (): Promise<void> => {
    while (true) {
      const idx = cursor
      cursor += 1
      if (idx >= toDownload.length) return

      const entry = toDownload[idx]
      const partPath = `${entry.destPath}.part`
      let lastError: Error | null = null
      let success = false

      for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
        try {
          await fs.mkdir(path.dirname(entry.destPath), { recursive: true })
          await downloadFile(entry.url, partPath)
          const actualSha = await computeFileSha256(partPath)
          if (actualSha.toLowerCase() !== entry.sha256.toLowerCase()) {
            throw new Error(
              `Checksum mismatch for ${entry.safeRel}: expected ${entry.sha256}, got ${actualSha}`
            )
          }
          await fs.rename(partPath, entry.destPath)
          success = true
          break
        } catch (err) {
          lastError = err as Error
          await fs.rm(partPath, { force: true }).catch(() => undefined)
          if (attempt < maxRetries && retryDelayMs > 0) {
            await new Promise((r) => setTimeout(r, retryDelayMs * attempt))
          }
        }
      }

      if (!success) {
        throw new Error(
          `ดาวน์โหลดไฟล์ ${entry.safeRel} ไม่สำเร็จหลังลอง ${maxRetries} ครั้ง: ${lastError?.message ?? 'unknown error'}`
        )
      }

      downloaded.push(entry.safeRel)
      completedCount += 1
      const entrySize = Math.max(0, entry.size)
      bytesCompleted += entrySize
      actualDownloadedBytes += entrySize
      onProgress?.({
        current: completedCount,
        total: validatedEntries.length,
        file: entry.safeRel,
        bytesDownloaded: bytesCompleted,
        bytesTotal: totalBytes,
        speedBytesPerSec: getSpeed()
      })
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))

  // Prune stale/unlisted files inside managedDirs (never touching preservedPaths)
  const expectedSet = new Set(validatedEntries.map((e) => e.safeRel.toLowerCase()))
  const deleted: string[] = []

  for (const dirInfo of safeManagedDirs) {
    const existingFiles = await listFilesRecursive(dirInfo.abs, gameDir)
    for (const rel of existingFiles) {
      if (isPathPreserved(rel, preserved)) continue
      if (expectedSet.has(rel.toLowerCase())) continue
      const target = resolveSafeChildPath(gameDir, rel)
      await fs.rm(target, { force: true })
      deleted.push(rel)
    }
  }

  return { downloaded, skipped, deleted }
}
