import type { ChildProcess } from 'node:child_process'
import {
  LaunchPrecheck,
  Version,
  createMinecraftProcessWatcher,
  launch,
  type LaunchOption
} from '@xmcl/core'
import type { DetectedPlayer, GameProcessEvent } from '../shared/types'
import { offlineUuidForName } from './profile-patcher'

export function parseJvmArgs(raw: string): string[] {
  return raw
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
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
  onStateChange?: (event: GameProcessEvent) => void
}

export class DirectGameLauncher {
  private activeProcess: ChildProcess | null = null

  isRunning(): boolean {
    return this.activeProcess !== null && this.activeProcess.exitCode === null && !this.activeProcess.killed
  }

  async launchGame(opts: DirectLaunchOptions): Promise<{ pid: number }> {
    if (this.isRunning()) {
      throw new Error('เกม Minecraft กำลังเปิดอยู่แล้ว')
    }

    const resolved = await Version.parse(opts.minecraftDir, opts.versionId)
    const playerUuid = (opts.player.uuid?.trim() || offlineUuidForName(opts.player.name)).replace(
      /-/g,
      ''
    )

    // No `server` / `--quickPlayMultiplayer` — open straight to the normal Minecraft Main Menu.
    const launchOption: LaunchOption = {
      gamePath: opts.gameDir,
      resourcePath: opts.minecraftDir,
      version: resolved,
      javaPath: opts.javaExec,
      extraJVMArgs: parseJvmArgs(opts.jvmArgs),
      gameProfile: {
        name: opts.player.name,
        id: playerUuid
      },
      accessToken: '0',
      userType: 'legacy',
      launcherName: opts.launcherName,
      launcherBrand: opts.launcherVersion,
      prechecks: [LaunchPrecheck.checkNatives, LaunchPrecheck.linkAssets],
      extraExecOption: {
        windowsHide: true
      }
    }

    const child = await launch(launchOption)
    this.activeProcess = child

    const pid = child.pid ?? 0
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
    }, 5000)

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
