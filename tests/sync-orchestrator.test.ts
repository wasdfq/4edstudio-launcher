import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { ResolvedVersion } from '@xmcl/core'
import { afterEach, describe, expect, it } from 'vitest'
import { loadRemoteConfig } from '../src/main/config-service'
import { DEFAULT_LAUNCHER_SETTINGS } from '../src/main/settings-store'
import {
  formatSyncErrorMessage,
  isPlayerAllowedDuringMaintenance,
  runSyncPipeline,
  type SyncDependencies
} from '../src/main/sync-orchestrator'
import type { PackManifest, RemoteConfig } from '../src/shared/types'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-orch-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

const sampleConfig: RemoteConfig = {
  projectName: 'Project 4Edstudio',
  server: { name: '4Ed RP', host: 'play.4edstudio.net', port: 25565, pinToServerList: true },
  maintenance: { enabled: false, message: '', allowedNames: ['StaffGuy'] },
  runtime: {
    minecraftVersion: '1.20.1',
    modLoader: 'fabric',
    loaderVersion: '0.16.9',
    javaVersion: 17
  },
  manifestUrl: 'https://raw.githubusercontent.com/4Ed/pack/main/manifest.json',
  theme: { accentColor: '#F28DCB', heroImageUrl: '', heroVideoUrl: '' },
  links: { discord: '', rules: '', website: '' },
  discordRpc: { enabled: false, clientId: '', details: '', state: '' },
  crashReport: { webhookUrl: '' },
  news: []
}

const sampleManifest: PackManifest = {
  packVersion: '1.0.5',
  generatedAt: '2026-12-29T00:00:00Z',
  managedDirs: ['mods'],
  preservedPaths: ['options.txt'],
  files: []
}

function makeFakeDeps(order: string[], overrides: Partial<SyncDependencies> = {}): Partial<SyncDependencies> {
  return {
    loadSettings: async () => ({ ...DEFAULT_LAUNCHER_SETTINGS }),
    saveSettings: async (_p, s) => s,
    loadRemoteConfig: async () => {
      order.push('config')
      return { config: sampleConfig, fromCache: false }
    },
    loadPackManifest: async () => {
      order.push('manifest')
      return sampleManifest
    },
    detectActivePlayerName: async () => ({ name: 'RegularPlayer', uuid: 'u-1' }),
    isGameRunning: () => false,
    ensureJavaRuntime: async () => {
      order.push('java')
      return { javaExec: 'java.exe', javawExec: 'javaw.exe' }
    },
    ensureMinecraftLoader: async () => {
      order.push('loader')
      return { versionId: 'fabric-loader-0.16.9-1.20.1' }
    },
    parseVersion: async () => ({ id: 'fabric-loader-0.16.9-1.20.1' }) as unknown as ResolvedVersion,
    ensureMinecraftAssets: async () => {
      order.push('assets')
      return { total: 10, downloaded: 0, skipped: 10 }
    },
    syncPackFiles: async () => {
      order.push('mods')
      return { downloaded: ['mods/a.jar'], skipped: [], deleted: [] }
    },
    upsertPinnedServer: async () => {
      order.push('servers')
    },
    launchDirectGame: async () => {
      order.push('launch')
      return { pid: 9999 }
    },
    ...overrides
  }
}

describe('sync-orchestrator', () => {
  it('runs complete direct-launch happy-path pipeline in exact order', async () => {
    const dir = await makeTempDir()
    const order: string[] = []
    const stages: string[] = []

    const res = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://raw.githubusercontent.com/4Ed/pack/main/config.json',
      appVersion: '1.0.0',
      deps: makeFakeDeps(order),
      onProgress: (ev) => stages.push(ev.stage)
    })

    expect(res).toMatchObject({ status: 'launched', launchMethod: 'direct' })
    expect(order).toEqual([
      'config',
      'manifest',
      'java',
      'loader',
      'assets',
      'mods',
      'servers',
      'launch'
    ])
    expect(stages[stages.length - 1]).toBe('done')
  })

  it('blocks regular players during maintenance while allowing allowlist & staffTestMode', async () => {
    const dir = await makeTempDir()
    const maintConfig: RemoteConfig = {
      ...sampleConfig,
      maintenance: { enabled: true, message: 'อัปเดตซีซั่น 2', allowedNames: ['StaffGuy'] }
    }

    expect(isPlayerAllowedDuringMaintenance(maintConfig, { name: 'Normal', uuid: '1' }, false)).toBe(false)
    expect(isPlayerAllowedDuringMaintenance(maintConfig, { name: 'staffguy', uuid: '2' }, false)).toBe(true)
    expect(isPlayerAllowedDuringMaintenance(maintConfig, { name: 'Normal', uuid: '1' }, true)).toBe(true)

    const order: string[] = []
    const res = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://example.com/config.json',
      deps: makeFakeDeps(order, {
        loadRemoteConfig: async () => ({ config: maintConfig, fromCache: false })
      })
    })
    expect(res).toEqual({ status: 'maintenance', message: 'อัปเดตซีซั่น 2' })
    expect(order).not.toContain('launch')
  })

  it('returns account-required when no player name is set and game-running when already playing', async () => {
    const dir = await makeTempDir()
    const orderNoAccount: string[] = []
    const noAcc = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://example.com/config.json',
      deps: makeFakeDeps(orderNoAccount, {
        detectActivePlayerName: async () => null
      })
    })
    expect(noAcc.status).toBe('account-required')
    expect(orderNoAccount).not.toContain('launch')

    const orderRunning: string[] = []
    const running = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://example.com/config.json',
      deps: makeFakeDeps(orderRunning, {
        isGameRunning: () => true
      })
    })
    expect(running.status).toBe('game-running')
    expect(orderRunning).not.toContain('launch')
  })

  it('falls back to cached remote config when offline', async () => {
    const dir = await makeTempDir()
    const cacheFile = path.join(dir, 'remote-config.json')
    await fs.writeFile(cacheFile, JSON.stringify(sampleConfig), 'utf8')

    const res = await loadRemoteConfig(
      'https://raw.githubusercontent.com/4Ed/pack/main/config.json',
      cacheFile,
      (async () => {
        throw new Error('network unreachable')
      }) as typeof fetch
    )

    expect(res.fromCache).toBe(true)
    expect(res.config.projectName).toBe('Project 4Edstudio')
    expect(res.warning).toBeTruthy()
  })

  it('formats DownloadAggregateError stack dumps cleanly while preserving normal Thai messages', () => {
    const rawDump =
      "Errors during install Minecraft fabric-loader-0.16.9-1.20.1's assets at C:\\Users\\phitt\\AppData\\Roaming\\.minecraft: " +
      'DownloadAggregateError: Multiple errors occurred during download process\n' +
      '    at download (C:\\app.asar\\node_modules\\@xmcl\\file-transfer\\dist\\index.js:651:11)\n' +
      '    at async InstallAssetTask.runTask (C:\\app.asar\\node_modules\\@xmcl\\task\\dist\\index.js:252:24)'

    expect(formatSyncErrorMessage(new Error(rawDump))).toBe(
      'ดาวน์โหลดไฟล์เกมไม่สำเร็จ (การเชื่อมต่อเซิร์ฟเวอร์ Mojang/เครือข่ายขัดข้องชั่วคราว) กรุณาตรวจสอบอินเทอร์เน็ตแล้วกด Sync & Play อีกครั้ง'
    )

    expect(formatSyncErrorMessage(new Error('เซิร์ฟเวอร์กำลังปิดปรับปรุงชั่วคราว'))).toBe(
      'เซิร์ฟเวอร์กำลังปิดปรับปรุงชั่วคราว'
    )
    expect(formatSyncErrorMessage(new Error('a'.repeat(300))).length).toBe(220)
  })

  it('skips loader, assets, mods, and servers on Fast-Boot hit and returns fastBoot: true', async () => {
    const dir = await makeTempDir()
    const order: string[] = []
    let wroteCache = false

    const res = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://raw.githubusercontent.com/4Ed/pack/main/config.json',
      appVersion: '1.0.0',
      deps: makeFakeDeps(order, {
        canUseFastBoot: async () => {
          order.push('fastboot-check')
          return { hit: true, versionId: 'fabric-loader-0.16.9-1.20.1', serverReady: true }
        },
        writeFastBootCache: async () => {
          wroteCache = true
        }
      })
    })

    expect(res).toMatchObject({ status: 'launched', launchMethod: 'direct', fastBoot: true })
    expect(order).toEqual(['config', 'manifest', 'java', 'fastboot-check', 'launch'])
    expect(wroteCache).toBe(false)
  })

  it('bypasses Fast-Boot on repair: true and clears the cache', async () => {
    const dir = await makeTempDir()
    const order: string[] = []
    let checkedFastBoot = false
    let clearedCache = false

    const res = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://raw.githubusercontent.com/4Ed/pack/main/config.json',
      repair: true,
      deps: makeFakeDeps(order, {
        canUseFastBoot: async () => {
          checkedFastBoot = true
          return { hit: true, versionId: 'fabric-loader-0.16.9-1.20.1', serverReady: true }
        },
        clearFastBootCache: async () => {
          clearedCache = true
        }
      })
    })

    expect(res.status).toBe('repaired')
    expect(checkedFastBoot).toBe(false)
    expect(clearedCache).toBe(true)
    expect(order).toContain('mods')
  })

  it('clears Fast-Boot cache when launchDirectGame throws on a Fast-Boot hit', async () => {
    const dir = await makeTempDir()
    const order: string[] = []
    let clearedCache = false

    const res = await runSyncPipeline({
      userDataDir: dir,
      remoteConfigUrl: 'https://raw.githubusercontent.com/4Ed/pack/main/config.json',
      deps: makeFakeDeps(order, {
        canUseFastBoot: async () => ({
          hit: true,
          versionId: 'fabric-loader-0.16.9-1.20.1',
          serverReady: true
        }),
        launchDirectGame: async () => {
          throw new Error('Failed to spawn java')
        },
        clearFastBootCache: async () => {
          clearedCache = true
        }
      })
    })

    expect(res.status).toBe('error')
    expect(clearedCache).toBe(true)
  })
})
