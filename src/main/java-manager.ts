import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export interface AdoptiumPlatform {
  os: 'windows' | 'mac'
  arch: 'x64' | 'aarch64'
}

export interface AdoptiumAsset {
  downloadUrl: string
  sha256: string
  fileName: string
  size: number
}

export function getAdoptiumPlatform(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): AdoptiumPlatform {
  if (platform === 'darwin') {
    return {
      os: 'mac',
      arch: arch === 'arm64' ? 'aarch64' : 'x64'
    }
  }
  return {
    os: 'windows',
    arch: arch === 'arm64' ? 'aarch64' : 'x64'
  }
}

export function parseAdoptiumLatestResponse(raw: unknown): AdoptiumAsset {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('Adoptium API returned no matching Java JRE asset')
  }
  const first = raw[0] as {
    binary?: {
      package?: {
        link?: string
        checksum?: string
        name?: string
        size?: number
      }
    }
  }
  const pkg = first?.binary?.package
  if (!pkg?.link || !pkg?.checksum || !pkg?.name) {
    throw new Error('Adoptium API response missing package download metadata')
  }
  return {
    downloadUrl: pkg.link,
    sha256: pkg.checksum.toLowerCase(),
    fileName: pkg.name,
    size: typeof pkg.size === 'number' ? pkg.size : 0
  }
}

export async function findJavaExecutables(
  rootDir: string,
  platform: NodeJS.Platform = process.platform
): Promise<{ javaExec: string; javawExec: string } | null> {
  const javaName = platform === 'win32' ? 'java.exe' : 'java'
  const javawName = platform === 'win32' ? 'javaw.exe' : 'java'

  async function walk(dir: string, depth: number): Promise<string | null> {
    if (depth > 5) return null
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return null
    }
    for (const entry of entries) {
      if (entry.isFile() && entry.name.toLowerCase() === javaName && path.basename(dir) === 'bin') {
        return path.join(dir, entry.name)
      }
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const found = await walk(path.join(dir, entry.name), depth + 1)
        if (found) return found
      }
    }
    return null
  }

  const javaExec = await walk(rootDir, 0)
  if (!javaExec) return null
  const candidateJavaw = path.join(path.dirname(javaExec), javawName)
  const javawExec = await fs
    .access(candidateJavaw)
    .then(() => candidateJavaw)
    .catch(() => javaExec)

  return { javaExec, javawExec }
}

async function computeSha256(filePath: string): Promise<string> {
  const hash = createHash('sha256')
  const buf = await fs.readFile(filePath)
  hash.update(buf)
  return hash.digest('hex')
}

async function extractArchive(
  archivePath: string,
  destDir: string,
  platform: NodeJS.Platform
): Promise<void> {
  await fs.mkdir(destDir, { recursive: true })
  if (platform === 'win32') {
    if (archivePath.toLowerCase().endsWith('.zip')) {
      // Built-in tar on Windows 10/11 extracts zip reliably and faster than PowerShell
      try {
        await execFileAsync('tar', ['-xf', archivePath, '-C', destDir], { windowsHide: true })
        return
      } catch {
        const escapedArchive = archivePath.replace(/'/g, "''")
        const escapedDest = destDir.replace(/'/g, "''")
        await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            `Expand-Archive -LiteralPath '${escapedArchive}' -DestinationPath '${escapedDest}' -Force`
          ],
          { windowsHide: true }
        )
        return
      }
    }
  }
  await execFileAsync('tar', ['-xzf', archivePath, '-C', destDir], { windowsHide: true })
}

export interface EnsureJavaOptions {
  javaVersion: number
  runtimesDir: string
  platform?: NodeJS.Platform
  arch?: string
  fetchImpl?: typeof fetch
  onProgress?: (percent: number, message: string) => void
}

export async function ensureJavaRuntime(
  opts: EnsureJavaOptions
): Promise<{ javaExec: string; javawExec: string }> {
  const platform = opts.platform ?? process.platform
  const arch = opts.arch ?? process.arch
  const fetchImpl = opts.fetchImpl ?? fetch

  const installDir = path.join(opts.runtimesDir, `java-${opts.javaVersion}`)
  const existing = await findJavaExecutables(installDir, platform)
  if (existing) {
    opts.onProgress?.(100, `พบ Java ${opts.javaVersion} พร้อมใช้งาน`)
    return existing
  }

  const target = getAdoptiumPlatform(platform, arch)
  const apiUrl = `https://api.adoptium.net/v3/assets/latest/${opts.javaVersion}/hotspot?architecture=${target.arch}&image_type=jre&os=${target.os}&vendor=eclipse`

  opts.onProgress?.(10, `กำลังค้นหา Java ${opts.javaVersion} (${target.os}/${target.arch})...`)
  const metaRes = await fetchImpl(apiUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000)
  })
  if (!metaRes.ok) {
    throw new Error(`ไม่สามารถดึงข้อมูล Java ${opts.javaVersion} จาก Adoptium ได้ (HTTP ${metaRes.status})`)
  }
  const asset = parseAdoptiumLatestResponse(await metaRes.json())

  await fs.mkdir(opts.runtimesDir, { recursive: true })
  const archivePath = path.join(opts.runtimesDir, asset.fileName)

  opts.onProgress?.(25, `กำลังดาวน์โหลด Java ${opts.javaVersion}...`)
  try {
    const dlRes = await fetchImpl(asset.downloadUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(180_000)
    })
    if (!dlRes.ok || !dlRes.body) {
      throw new Error(`ดาวน์โหลด Java ${opts.javaVersion} ไม่สำเร็จ (HTTP ${dlRes.status})`)
    }

    const nodeStream = Readable.fromWeb(dlRes.body as Parameters<typeof Readable.fromWeb>[0])
    await pipeline(nodeStream, createWriteStream(archivePath))
  } catch (err) {
    await fs.rm(archivePath, { force: true }).catch(() => undefined)
    throw err
  }

  opts.onProgress?.(75, `กำลังตรวจสอบความถูกต้องของ Java ${opts.javaVersion}...`)
  const actualSha = await computeSha256(archivePath)
  if (actualSha.toLowerCase() !== asset.sha256.toLowerCase()) {
    await fs.rm(archivePath, { force: true })
    throw new Error(`Java ${opts.javaVersion} checksum mismatch: expected ${asset.sha256}, got ${actualSha}`)
  }

  opts.onProgress?.(85, `กำลังแตกไฟล์ Java ${opts.javaVersion}...`)
  await fs.rm(installDir, { recursive: true, force: true })
  await extractArchive(archivePath, installDir, platform)
  await fs.rm(archivePath, { force: true })

  const installed = await findJavaExecutables(installDir, platform)
  if (!installed) {
    throw new Error(`ติดตั้ง Java ${opts.javaVersion} แล้วแต่ไม่พบไฟล์ java binary`)
  }

  if (platform === 'darwin') {
    await fs.chmod(installed.javaExec, 0o755).catch(() => undefined)
  }

  opts.onProgress?.(100, `ติดตั้ง Java ${opts.javaVersion} เรียบร้อย`)
  return installed
}
