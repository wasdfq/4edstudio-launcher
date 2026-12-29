import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { DEFAULT_PRESERVED_PATHS, assertSafeRelativePath, validatePackManifest } from '../../src/shared/schemas'
import type { FileSyncPolicy, ManifestFileEntry, PackManifest } from '../../src/shared/types'

const execFileAsync = promisify(execFile)

export interface AssetUploadItem {
  localPath: string
  relativePath: string
  assetName: string
  policy: FileSyncPolicy
}

export interface BuildManifestOptions {
  version: string
  repo: string
  sourceDir: string
  managedDirs?: string[]
  preservedPaths?: string[]
  externalModsFile?: string
}

export interface BuildManifestResult {
  manifest: PackManifest
  assetsToUpload: AssetUploadItem[]
}

/**
 * Deterministic, collision-safe GitHub Release asset name.
 * Flattens subdirectories AND embeds a short SHA-256 hash of the normalized relative path
 * so two files with the same basename (e.g. config/a/settings.json & config/b/settings.json)
 * never collide on GitHub Releases.
 */
export function toReleaseAssetName(relativePath: string): string {
  const safeRel = assertSafeRelativePath(relativePath)
  const pathHash = createHash('sha256').update(safeRel.toLowerCase()).digest('hex').slice(0, 8)
  const sanitized = safeRel
    .replace(/\//g, '__')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
  const ext = path.extname(sanitized)
  const stem = ext ? sanitized.slice(0, -ext.length) : sanitized
  return `${stem.slice(0, 120)}-${pathHash}${ext}`
}

async function computeSha256(filePath: string): Promise<{ sha256: string; size: number }> {
  const buf = await fs.readFile(filePath)
  const sha256 = createHash('sha256').update(buf).digest('hex')
  return { sha256, size: buf.length }
}

async function collectFiles(baseDir: string, currentDir = baseDir): Promise<string[]> {
  let entries
  try {
    entries = await fs.readdir(currentDir, { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }

  const results: string[] = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(baseDir, full)))
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/')
      results.push(rel)
    }
  }
  return results.sort()
}

export async function buildManifest(opts: BuildManifestOptions): Promise<BuildManifestResult> {
  const version = opts.version.trim().replace(/^pack-/i, '')
  const repo = opts.repo.trim()
  if (!version) throw new Error('Missing --version')
  if (!repo || !repo.includes('/')) throw new Error('Invalid --repo (expected owner/repo)')

  const releaseTag = `pack-${version}`
  const syncRoot = path.join(opts.sourceDir, 'sync')
  const seedRoot = path.join(opts.sourceDir, 'seed')

  const files: ManifestFileEntry[] = []
  const assetsToUpload: AssetUploadItem[] = []
  const seenAssetNames = new Set<string>()
  const seenRelPaths = new Set<string>()

  const scanBucket = async (root: string, policy: FileSyncPolicy) => {
    const relFiles = await collectFiles(root)
    for (const rel of relFiles) {
      const safeRel = assertSafeRelativePath(rel)
      if (seenRelPaths.has(safeRel.toLowerCase())) {
        throw new Error(`Duplicate relative path across sync/ and seed/: ${safeRel}`)
      }
      seenRelPaths.add(safeRel.toLowerCase())

      const localPath = path.join(root, ...safeRel.split('/'))
      const { sha256, size } = await computeSha256(localPath)
      const assetName = toReleaseAssetName(safeRel)
      if (seenAssetNames.has(assetName.toLowerCase())) {
        throw new Error(`Release asset name collision detected for ${safeRel} -> ${assetName}`)
      }
      seenAssetNames.add(assetName.toLowerCase())

      files.push({
        path: safeRel,
        sha256,
        size,
        policy,
        url: `https://github.com/${repo}/releases/download/${releaseTag}/${encodeURIComponent(assetName)}`
      })
      assetsToUpload.push({ localPath, relativePath: safeRel, assetName, policy })
    }
  }

  await scanBucket(syncRoot, 'sync')
  await scanBucket(seedRoot, 'seed-once')

  // Merge optional external-mods.json (e.g. Modrinth direct CDN links)
  const externalFile = opts.externalModsFile ?? path.join(opts.sourceDir, 'external-mods.json')
  try {
    const raw = JSON.parse(await fs.readFile(externalFile, 'utf8')) as unknown
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue
        const rec = item as Partial<ManifestFileEntry>
        if (!rec.path || !rec.sha256 || !rec.url) continue
        const safeRel = assertSafeRelativePath(rec.path)
        if (seenRelPaths.has(safeRel.toLowerCase())) {
          throw new Error(`Duplicate relative path in external-mods.json: ${safeRel}`)
        }
        seenRelPaths.add(safeRel.toLowerCase())
        files.push({
          path: safeRel,
          sha256: rec.sha256.toLowerCase(),
          size: typeof rec.size === 'number' ? rec.size : 0,
          policy: rec.policy === 'seed-once' ? 'seed-once' : 'sync',
          url: rec.url
        })
      }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err
    }
  }

  files.sort((a, b) => a.path.localeCompare(b.path))

  const manifest: PackManifest = validatePackManifest({
    packVersion: version,
    generatedAt: new Date().toISOString(),
    managedDirs: opts.managedDirs ?? ['mods'],
    preservedPaths: Array.from(new Set([...DEFAULT_PRESERVED_PATHS, ...(opts.preservedPaths ?? [])])),
    files
  })

  return { manifest, assetsToUpload }
}

export async function publishRelease(opts: {
  version: string
  repo: string
  assetsToUpload: AssetUploadItem[]
  notes?: string
}): Promise<void> {
  const version = opts.version.trim().replace(/^pack-/i, '')
  const tag = `pack-${version}`
  const stagingDir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-pack-stage-'))

  try {
    const stagedFiles: string[] = []
    for (const item of opts.assetsToUpload) {
      const target = path.join(stagingDir, item.assetName)
      await fs.copyFile(item.localPath, target)
      stagedFiles.push(target)
    }

    // Create empty release first (--latest=false), then upload assets in chunks of 25
    // so large modpacks never hit Windows CreateProcess 32 KB command-line limit.
    await execFileAsync(
      'gh',
      [
        'release',
        'create',
        tag,
        '--repo',
        opts.repo,
        '--title',
        `Pack v${version}`,
        '--notes',
        opts.notes ?? `Project 4Edstudio modpack release v${version} (${stagedFiles.length} assets)`,
        '--latest=false'
      ],
      { windowsHide: true }
    )

    const chunkSize = 25
    for (let i = 0; i < stagedFiles.length; i += chunkSize) {
      const batch = stagedFiles.slice(i, i + chunkSize)
      await execFileAsync(
        'gh',
        ['release', 'upload', tag, '--repo', opts.repo, '--clobber', ...batch],
        { windowsHide: true }
      )
    }
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true })
  }
}

function parseCliArgs(argv: string[]): { command: string; flags: Record<string, string> } {
  const command = argv[0] ?? 'build'
  const flags: Record<string, string> = {}
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg.startsWith('--')) {
      const key = arg.slice(2)
      const val = argv[i + 1]
      if (val && !val.startsWith('--')) {
        flags[key] = val
        i += 1
      } else {
        flags[key] = 'true'
      }
    }
  }
  return { command, flags }
}

async function runCli(): Promise<void> {
  const { command, flags } = parseCliArgs(process.argv.slice(2))
  const version = flags.version || ''
  const repo = flags.repo || ''
  const sourceDir = path.resolve(flags.source || 'pack-example/pack-source')
  const outPath = path.resolve(flags.out || 'pack-example/manifest.json')
  const managedDirs = flags.managed ? flags.managed.split(',').map((s) => s.trim()).filter(Boolean) : ['mods']

  const { manifest, assetsToUpload } = await buildManifest({
    version,
    repo,
    sourceDir,
    managedDirs
  })

  await fs.mkdir(path.dirname(outPath), { recursive: true })
  await fs.writeFile(outPath, JSON.stringify(manifest, null, 2), 'utf8')
  console.log(
    `[pack-publisher] Built ${outPath} (v${manifest.packVersion}, ${manifest.files.length} files, ${assetsToUpload.length} release assets)`
  )

  if (command === 'publish') {
    console.log(`[pack-publisher] Publishing GitHub Release pack-${manifest.packVersion} to ${repo} (--latest=false)...`)
    await publishRelease({ version: manifest.packVersion, repo, assetsToUpload })
    console.log(`[pack-publisher] Release pack-${manifest.packVersion} published successfully!`)
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error(`[pack-publisher] Error: ${(err as Error).message}`)
    process.exit(1)
  })
}
