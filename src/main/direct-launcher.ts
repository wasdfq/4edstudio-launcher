import { execFile, type ChildProcess } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  LaunchPrecheck,
  MinecraftFolder,
  Version,
  createMinecraftProcessWatcher,
  launch,
  type LaunchOption,
  type ResolvedVersion
} from '@xmcl/core'
import type { DetectedPlayer, GameProcessEvent } from '../shared/types'
import { offlineUuidForName } from './profile-patcher'

const execFileAsync = promisify(execFile)

export function parseJvmArgs(raw: string): string[] {
  return raw
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
}

export function isNativeForCurrentArch(libName: string, arch: string = process.arch): boolean {
  const lower = libName.toLowerCase()
  const isArm64 = lower.includes('arm64') || lower.includes('aarch64')
  const isX86 = lower.includes('-x86') && !lower.includes('x86_64')
  if (arch === 'arm64') {
    if (isX86) return false
    return true
  }
  // x64 default: skip arm64/aarch64 and 32-bit x86 natives so x64 dlls are never overwritten
  if (isArm64 || isX86) return false
  return true
}

/**
 * Extracts only current-arch native libraries sequentially using built-in `tar -xf`,
 * working around @xmcl/core's LaunchPrecheck.checkNatives hanging/truncating lwjgl.dll on Windows.
 */
export async function extractPlatformNatives(
  resourceDir: string,
  version: ResolvedVersion,
  nativeRoot: string,
  arch: string = process.arch
): Promise<void> {
  const folder = MinecraftFolder.from(resourceDir)
  const natives = version.libraries.filter(
    (lib) => lib.isNative && isNativeForCurrentArch(lib.name, arch)
  )
  const markerPath = path.join(nativeRoot, '.4ed-natives-ready.json')

  try {
    const marker = JSON.parse(await fs.readFile(markerPath, 'utf8')) as {
      versionId?: string
      arch?: string
      count?: number
    }
    if (
      marker.versionId === version.id &&
      marker.arch === arch &&
      marker.count === natives.length
    ) {
      return
    }
  } catch {
    // Re-extract cleanly
  }

  await fs.rm(nativeRoot, { recursive: true, force: true })
  await fs.mkdir(nativeRoot, { recursive: true })

  for (const lib of natives) {
    const relPath = lib.download?.path
    if (!relPath) continue
    const jarPath = folder.getLibraryByPath(relPath)
    try {
      await fs.access(jarPath)
    } catch {
      continue
    }
    await execFileAsync('tar', ['-xf', jarPath, '-C', nativeRoot], { windowsHide: true })
  }

  await fs.writeFile(
    markerPath,
    JSON.stringify({ versionId: version.id, arch, count: natives.length }, null, 2),
    'utf8'
  )
}

export async function resolveGuiJavaExec(
  javaExec: string,
  platform: NodeJS.Platform = process.platform
): Promise<string> {
  if (platform !== 'win32') return javaExec
  if (!/java\.exe$/i.test(javaExec)) return javaExec
  const javawPath = javaExec.replace(/java\.exe$/i, 'javaw.exe')
  try {
    await fs.access(javawPath)
    return javawPath
  } catch {
    return javaExec
  }
}

export interface DirectLaunchOptions {
  versionId: string
  gameDir: string
  minecraftDir: string
  javaExec: string
  jvmArgs: string
  player: DetectedPlayer
  launcherName: string
  launcherVersion: string
  closeOnLaunch?: boolean
  onStateChange?: (event: GameProcessEvent) => void
}

export class DirectGameLauncher {
  private activeProcess: ChildProcess | null = null

  isRunning(): boolean {
    return this.activeProcess !== null && this.activeProcess.exitCode === null && !this.activeProcess.killed
  }

  detachActiveProcess(): void {
    if (!this.activeProcess) return
    try {
      this.activeProcess.unref()
    } catch {
      // ignore
    }
  }

  async launchGame(opts: DirectLaunchOptions): Promise<{ pid: number }> {
    if (this.isRunning()) {
      throw new Error('เกม Minecraft กำลังเปิดอยู่แล้ว')
    }

    const resolved = await Version.parse(opts.minecraftDir, opts.versionId)
    const folder = MinecraftFolder.from(opts.minecraftDir)
    const nativeRoot = folder.getNativesRoot(resolved.id)
    await extractPlatformNatives(opts.minecraftDir, resolved, nativeRoot)

    const playerUuid = (opts.player.uuid?.trim() || offlineUuidForName(opts.player.name)).replace(
      /-/g,
      ''
    )

    const effectiveJavaPath = await resolveGuiJavaExec(opts.javaExec)
    const shouldDetachQuietly = Boolean(opts.closeOnLaunch)

    // No `server` / `--quickPlayMultiplayer` — open straight to the normal Minecraft Main Menu.
    const launchOption: LaunchOption = {
      gamePath: opts.gameDir,
      resourcePath: opts.minecraftDir,
      version: resolved,
      javaPath: effectiveJavaPath,
      extraJVMArgs: parseJvmArgs(opts.jvmArgs),
      gameProfile: {
        name: opts.player.name,
        id: playerUuid
      },
      accessToken: '0',
      userType: 'legacy',
      launcherName: opts.launcherName,
      launcherBrand: opts.launcherVersion,
      nativeRoot,
      prechecks: [LaunchPrecheck.linkAssets],
      extraExecOption: shouldDetachQuietly
        ? {
            detached: true,
            windowsHide: true,
            stdio: 'ignore'
          }
        : {
            detached: true,
            windowsHide: true
          }
    }

    const child = await launch(launchOption)
    this.activeProcess = child

    const pid = child.pid ?? 0

    if (shouldDetachQuietly) {
      let earlyErr: Error | null = null
      let exitedEarly = false
      let exitCode: number | null = null

      const onError = (err: Error) => {
        earlyErr = err
      }
      const onExit = (code: number | null) => {
        exitedEarly = true
        exitCode = code
        if (this.activeProcess === child) this.activeProcess = null
      }

      child.once('error', onError)
      child.once('exit', onExit)
      opts.onStateChange?.({ state: 'launching', pid })

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          child.removeListener('error', onError)
          child.removeListener('exit', onExit)
          if (earlyErr) {
            reject(earlyErr)
          } else if (exitedEarly && typeof exitCode === 'number' && exitCode !== 0) {
            reject(new Error(`Minecraft ปิดตัวทันที (exit code ${exitCode})`))
          } else {
            resolve()
          }
        }, 1500)

        const onExitResolve = (code: number | null) => {
          clearTimeout(timer)
          child.removeListener('error', onError)
          child.removeListener('exit', onExit)
          if (earlyErr) {
            reject(earlyErr)
          } else if (typeof code === 'number' && code !== 0) {
            reject(new Error(`Minecraft ปิดตัวทันที (exit code ${code})`))
          } else {
            resolve()
          }
        }
        child.once('exit', onExitResolve)
      })

      try {
        child.unref()
      } catch {
        // ignore
      }
      opts.onStateChange?.({ state: 'running', pid })
      return { pid }
    }

    const recentLines: string[] = []
    const pushOutput = (chunk: unknown) => {
      const text = String(chunk ?? '')
      for (const line of text.split(/\r?\n/)) {
        const clean = line.trim()
        if (!clean) continue
        recentLines.push(clean)
        if (recentLines.length > 40) recentLines.shift()
      }
    }

    child.stdout?.on('data', pushOutput)
    child.stderr?.on('data', pushOutput)

    let readyEmitted = false
    let exited = false
    let earlyExitError: string | null = null

    const emitRunning = () => {
      if (readyEmitted || exited) return
      readyEmitted = true
      opts.onStateChange?.({ state: 'running', pid })
    }

    opts.onStateChange?.({ state: 'launching', pid })

    const fallbackReadyTimer = setTimeout(() => {
      if (this.activeProcess === child && !exited) {
        emitRunning()
      }
    }, 15000)

    const watcher = createMinecraftProcessWatcher(child)

    watcher.on('minecraft-window-ready', () => {
      clearTimeout(fallbackReadyTimer)
      emitRunning()
    })

    watcher.on('error', (err) => {
      clearTimeout(fallbackReadyTimer)
      exited = true
      if (this.activeProcess === child) this.activeProcess = null
      const summary = err instanceof Error ? err.message : String(err ?? 'Unknown launch error')
      earlyExitError = summary
      opts.onStateChange?.({
        state: 'exited',
        pid,
        crashed: true,
        errorSummary: summary
      })
    })

    watcher.on('minecraft-exit', ({ code, crashReport }) => {
      clearTimeout(fallbackReadyTimer)
      exited = true
      if (this.activeProcess === child) this.activeProcess = null
      const crashed = typeof code === 'number' && code !== 0
      const tailHint = recentLines.slice(-4).join(' | ').slice(0, 200)
      const summary = crashed
        ? crashReport?.trim()
          ? crashReport.trim().split(/\r?\n/)[0]
          : tailHint || `Exit code ${code}`
        : undefined
      if (crashed && summary) earlyExitError = summary
      opts.onStateChange?.({
        state: 'exited',
        pid,
        exitCode: code,
        crashed,
        errorSummary: summary
      })
    })

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (earlyExitError) reject(new Error(earlyExitError))
        else resolve()
      }, 500)
      child.once('exit', (code) => {
        clearTimeout(timer)
        if (typeof code === 'number' && code !== 0) {
          const hint = recentLines.slice(-4).join(' | ').slice(0, 200)
          reject(new Error(earlyExitError || hint || `Minecraft ปิดตัวทันที (exit code ${code})`))
        } else {
          resolve()
        }
      })
    })

    return { pid }
  }
}
