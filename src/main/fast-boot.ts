import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  DEFAULT_PRESERVED_PATHS,
  assertSafeRelativePath,
  resolveSafeChildPath
} from '../shared/schemas'
import type { PackManifest, RuntimeConfig, ServerConfig } from '../shared/types'

export interface FastBootCacheRecord {
  schemaVersion: 1
  runtimeKey: string
  manifestFingerprint: string
  packVersion: string
  versionId: string
  minecraftDir: string
  gameDir: string
  javaExec: string
  serverKey: string
  savedAt: string
}

export interface CanUseFastBootOptions {
  cacheFile: string
  gameDir: string
  minecraftDir: string
  javaExec: string
  runtime: RuntimeConfig
  manifest: PackManifest
  server: ServerConfig
}

export type FastBootCheckResult =
  | { hit: true; versionId: string; serverReady: boolean }
  | { hit: false; reason: string }

function normalizePath(target: string): string {
  const resolved = path.resolve(target)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function normalizeRel(relPath: string): string {
  return assertSafeRelativePath(relPath).replace(/\\/g, '/')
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

async function isFile(target: string): Promise<boolean> {
  try {
    const stat = await fs.stat(target)
    return stat.isFile()
  } catch {
    return false
  }
}

async function isDirectory(target: string): Promise<boolean> {
  try {
    const stat = await fs.stat(target)
    return stat.isDirectory()
  } catch {
    return false
  }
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

export function computeRuntimeKey(runtime: RuntimeConfig): string {
  return `${runtime.minecraftVersion}|${runtime.modLoader}|${runtime.loaderVersion}|${runtime.javaVersion}`
}

export function computeServerKey(server: ServerConfig): string {
  return `${server.pinToServerList ? '1' : '0'}|${server.name}|${server.host}|${server.port}`
}

export function computeManifestFingerprint(manifest: PackManifest): string {
  const managedDirs = manifest.managedDirs
    .map((dir) => normalizeRel(dir).toLowerCase())
    .sort((a, b) => a.localeCompare(b))
  const preservedPaths = manifest.preservedPaths
    .map((p) => normalizeRel(p).toLowerCase())
    .sort((a, b) => a.localeCompare(b))
  const files = manifest.files
    .map((f) => ({
      path: normalizeRel(f.path),
      sha256: f.sha256.toLowerCase(),
      size: Math.max(0, f.size),
      policy: f.policy
    }))
    .sort((a, b) => a.path.toLowerCase().localeCompare(b.path.toLowerCase()))

  const payload = JSON.stringify({
    packVersion: manifest.packVersion,
    managedDirs,
    preservedPaths,
    files
  })
  return createHash('sha256').update(payload).digest('hex')
}

export async function canUseFastBoot(opts: CanUseFastBootOptions): Promise<FastBootCheckResult> {
  try {
    const raw = await fs.readFile(opts.cacheFile, 'utf8')
    const record = JSON.parse(raw) as Partial<FastBootCacheRecord>
    if (record.schemaVersion !== 1) {
      return { hit: false, reason: 'schema-mismatch' }
    }
    if (!record.versionId || typeof record.versionId !== 'string') {
      return { hit: false, reason: 'missing-version-id' }
    }
    if (/[\\/]|^\.\.?$/.test(record.versionId)) {
      return { hit: false, reason: 'invalid-version-id' }
    }

    if (record.runtimeKey !== computeRuntimeKey(opts.runtime)) {
      return { hit: false, reason: 'runtime-changed' }
    }

    const expectedFingerprint = computeManifestFingerprint(opts.manifest)
    if (record.manifestFingerprint !== expectedFingerprint) {
      return { hit: false, reason: 'manifest-changed' }
    }

    if (
      !record.minecraftDir ||
      normalizePath(record.minecraftDir) !== normalizePath(opts.minecraftDir)
    ) {
      return { hit: false, reason: 'minecraft-dir-changed' }
    }
    if (!record.gameDir || normalizePath(record.gameDir) !== normalizePath(opts.gameDir)) {
      return { hit: false, reason: 'game-dir-changed' }
    }
    if (!record.javaExec || normalizePath(record.javaExec) !== normalizePath(opts.javaExec)) {
      return { hit: false, reason: 'java-exec-changed' }
    }

    if (!(await isFile(opts.javaExec))) {
      return { hit: false, reason: 'java-missing' }
    }

    const versionJsonPath = path.join(
      opts.minecraftDir,
      'versions',
      record.versionId,
      `${record.versionId}.json`
    )
    if (!(await isFile(versionJsonPath))) {
      return { hit: false, reason: 'version-json-missing' }
    }

    const indexesDir = path.join(opts.minecraftDir, 'assets', 'indexes')
    const objectsDir = path.join(opts.minecraftDir, 'assets', 'objects')
    if (!(await isDirectory(indexesDir)) || !(await isDirectory(objectsDir))) {
      return { hit: false, reason: 'assets-dir-missing' }
    }

    const preserved = Array.from(
      new Set([
        ...DEFAULT_PRESERVED_PATHS,
        ...opts.manifest.preservedPaths.map(assertSafeRelativePath)
      ])
    )

    const expectedSet = new Set<string>()
    for (const entry of opts.manifest.files) {
      const safeRel = assertSafeRelativePath(entry.path)
      expectedSet.add(safeRel.toLowerCase())

      if (isPathPreserved(safeRel, preserved)) {
        continue
      }

      const destPath = resolveSafeChildPath(opts.gameDir, entry.path)
      let stat
      try {
        stat = await fs.stat(destPath)
      } catch {
        return { hit: false, reason: 'file-missing' }
      }
      if (!stat.isFile()) {
        return { hit: false, reason: 'file-not-regular' }
      }
      if (entry.policy === 'sync' && entry.size > 0 && stat.size !== entry.size) {
        return { hit: false, reason: 'file-size-mismatch' }
      }
    }

    for (const dir of opts.manifest.managedDirs) {
      const absDir = resolveSafeChildPath(opts.gameDir, dir)
      const existingFiles = await listFilesRecursive(absDir, opts.gameDir)
      for (const rel of existingFiles) {
        if (isPathPreserved(rel, preserved)) continue
        if (!expectedSet.has(rel.toLowerCase())) {
          return { hit: false, reason: 'stray-managed-file' }
        }
      }
    }

    const serverReady = !opts.server.pinToServerList
      ? true
      : record.serverKey === computeServerKey(opts.server) &&
        (await isFile(path.join(opts.gameDir, 'servers.dat')))

    return {
      hit: true,
      versionId: record.versionId,
      serverReady
    }
  } catch {
    return { hit: false, reason: 'check-error' }
  }
}

export async function writeFastBootCache(
  cacheFile: string,
  record: Omit<FastBootCacheRecord, 'schemaVersion' | 'savedAt'>
): Promise<void> {
  const dir = path.dirname(cacheFile)
  await fs.mkdir(dir, { recursive: true })
  const payload: FastBootCacheRecord = {
    schemaVersion: 1,
    ...record,
    savedAt: new Date().toISOString()
  }
  const tmpPath = path.join(
    dir,
    `.${path.basename(cacheFile)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  )
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), 'utf8')
  await fs.rename(tmpPath, cacheFile)
}

export async function clearFastBootCache(cacheFile: string): Promise<void> {
  await fs.rm(cacheFile, { force: true }).catch(() => undefined)
}
