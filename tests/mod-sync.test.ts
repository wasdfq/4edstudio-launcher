import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { syncPackFiles } from '../src/main/mod-sync'
import type { PackManifest } from '../src/shared/types'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-sync-'))
  tempDirs.push(dir)
  return dir
}

function sha256(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('mod-sync', () => {
  it('downloads missing sync files, skips unchanged ones, and fixes corrupted ones', async () => {
    const gameDir = await makeTempDir()
    const filesMap = new Map<string, string>([
      ['https://cdn.test/a.jar', 'MOD_A_CONTENT'],
      ['https://cdn.test/b.jar', 'MOD_B_CONTENT']
    ])

    const manifest: PackManifest = {
      packVersion: '1.0.0',
      generatedAt: '2026-12-29T00:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: ['options.txt', 'saves'],
      files: [
        {
          path: 'mods/a.jar',
          sha256: sha256('MOD_A_CONTENT'),
          size: 13,
          policy: 'sync',
          url: 'https://cdn.test/a.jar'
        },
        {
          path: 'mods/b.jar',
          sha256: sha256('MOD_B_CONTENT'),
          size: 13,
          policy: 'sync',
          url: 'https://cdn.test/b.jar'
        }
      ]
    }

    const downloadCalls: string[] = []
    const mockDownload = async (url: string, dest: string) => {
      downloadCalls.push(url)
      await fs.writeFile(dest, filesMap.get(url) ?? '', 'utf8')
    }

    // First run downloads both
    const r1 = await syncPackFiles({ gameDir, manifest, downloadFile: mockDownload })
    expect(r1.downloaded.sort()).toEqual(['mods/a.jar', 'mods/b.jar'])
    expect(r1.skipped).toEqual([])

    // Second run skips both
    downloadCalls.length = 0
    const r2 = await syncPackFiles({ gameDir, manifest, downloadFile: mockDownload })
    expect(downloadCalls).toEqual([])
    expect(r2.skipped.sort()).toEqual(['mods/a.jar', 'mods/b.jar'])

    // Corrupt mods/b.jar — third run re-downloads only mods/b.jar
    await fs.writeFile(path.join(gameDir, 'mods/b.jar'), 'CORRUPTED', 'utf8')
    const r3 = await syncPackFiles({ gameDir, manifest, downloadFile: mockDownload })
    expect(r3.downloaded).toEqual(['mods/b.jar'])
    expect(await fs.readFile(path.join(gameDir, 'mods/b.jar'), 'utf8')).toBe('MOD_B_CONTENT')
  })

  it('respects seed-once policy and only resets when repair+resetSeedConfigs is true', async () => {
    const gameDir = await makeTempDir()
    const defaultCfg = 'mic=100'
    const manifest: PackManifest = {
      packVersion: '1.0.0',
      generatedAt: '2026-12-29T00:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: ['options.txt'],
      files: [
        {
          path: 'config/voicechat/client.properties',
          sha256: sha256(defaultCfg),
          size: defaultCfg.length,
          policy: 'seed-once',
          url: 'https://cdn.test/voice.properties'
        }
      ]
    }

    const mockDownload = async (_url: string, dest: string) => {
      await fs.writeFile(dest, defaultCfg, 'utf8')
    }

    // First sync seeds default config
    await syncPackFiles({ gameDir, manifest, downloadFile: mockDownload })
    const cfgPath = path.join(gameDir, 'config/voicechat/client.properties')
    expect(await fs.readFile(cfgPath, 'utf8')).toBe(defaultCfg)

    // Player edits their mic volume
    await fs.writeFile(cfgPath, 'mic=65', 'utf8')

    // Normal sync preserves player edit
    await syncPackFiles({ gameDir, manifest, downloadFile: mockDownload })
    expect(await fs.readFile(cfgPath, 'utf8')).toBe('mic=65')

    // Normal repair also preserves player edit
    await syncPackFiles({ gameDir, manifest, repair: true, resetSeedConfigs: false, downloadFile: mockDownload })
    expect(await fs.readFile(cfgPath, 'utf8')).toBe('mic=65')

    // Repair WITH resetSeedConfigs restores default
    await syncPackFiles({ gameDir, manifest, repair: true, resetSeedConfigs: true, downloadFile: mockDownload })
    expect(await fs.readFile(cfgPath, 'utf8')).toBe(defaultCfg)
  })

  it('prunes stale mods while strictly preserving player-owned files', async () => {
    const gameDir = await makeTempDir()
    await fs.mkdir(path.join(gameDir, 'mods'), { recursive: true })
    await fs.mkdir(path.join(gameDir, 'resourcepacks'), { recursive: true })
    await fs.mkdir(path.join(gameDir, 'shaderpacks'), { recursive: true })
    await fs.mkdir(path.join(gameDir, 'saves/world1'), { recursive: true })

    await fs.writeFile(path.join(gameDir, 'mods/old-removed.jar'), 'OLD')
    await fs.writeFile(path.join(gameDir, 'options.txt'), 'fov:90')
    await fs.writeFile(path.join(gameDir, 'resourcepacks/my.zip'), 'PACK')
    await fs.writeFile(path.join(gameDir, 'shaderpacks/cool.zip'), 'SHADER')
    await fs.writeFile(path.join(gameDir, 'saves/world1/level.dat'), 'SAVE')

    const manifest: PackManifest = {
      packVersion: '1.1.0',
      generatedAt: '2026-12-29T00:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: [],
      files: []
    }

    const res = await syncPackFiles({
      gameDir,
      manifest,
      downloadFile: async () => undefined
    })

    expect(res.deleted).toEqual(['mods/old-removed.jar'])
    expect(await fs.readFile(path.join(gameDir, 'options.txt'), 'utf8')).toBe('fov:90')
    expect(await fs.readFile(path.join(gameDir, 'resourcepacks/my.zip'), 'utf8')).toBe('PACK')
    expect(await fs.readFile(path.join(gameDir, 'shaderpacks/cool.zip'), 'utf8')).toBe('SHADER')
    expect(await fs.readFile(path.join(gameDir, 'saves/world1/level.dat'), 'utf8')).toBe('SAVE')
  })

  it('rejects path traversal entries without touching disk', async () => {
    const gameDir = await makeTempDir()
    const manifest: PackManifest = {
      packVersion: '1.0.0',
      generatedAt: '2026-12-29T00:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: [],
      files: [
        {
          path: '../pwned.jar',
          sha256: sha256('EVIL'),
          size: 4,
          policy: 'sync',
          url: 'https://cdn.test/evil.jar'
        }
      ]
    }

    await expect(
      syncPackFiles({
        gameDir,
        manifest,
        downloadFile: async (_u, dest) => {
          await fs.writeFile(dest, 'EVIL')
        }
      })
    ).rejects.toThrow(/traversal/i)
  })

  it('protects preservedPaths from being overwritten even if listed in manifest', async () => {
    const gameDir = await makeTempDir()
    await fs.writeFile(path.join(gameDir, 'options.txt'), 'fov:95')
    const manifest: PackManifest = {
      packVersion: '1.0.0',
      generatedAt: '2026-12-29T00:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: ['options.txt'],
      files: [
        {
          path: 'options.txt',
          sha256: sha256('OVERWRITE'),
          size: 9,
          policy: 'sync',
          url: 'https://cdn.test/options.txt'
        }
      ]
    }
    let downloaded = false
    const res = await syncPackFiles({
      gameDir,
      manifest,
      downloadFile: async () => {
        downloaded = true
      }
    })
    expect(downloaded).toBe(false)
    expect(res.skipped).toEqual(['options.txt'])
    expect(await fs.readFile(path.join(gameDir, 'options.txt'), 'utf8')).toBe('fov:95')
  })

  it('retries transient download failures and succeeds', async () => {
    const gameDir = await makeTempDir()
    const manifest: PackManifest = {
      packVersion: '1.0.0',
      generatedAt: '2026-12-29T00:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: [],
      files: [
        {
          path: 'mods/flaky.jar',
          sha256: sha256('GOOD_MOD'),
          size: 8,
          policy: 'sync',
          url: 'https://cdn.test/flaky.jar'
        }
      ]
    }

    let attempts = 0
    const res = await syncPackFiles({
      gameDir,
      manifest,
      retryDelayMs: 0,
      downloadFile: async (_u, dest) => {
        attempts += 1
        if (attempts === 1) throw new Error('temporary network drop')
        await fs.writeFile(dest, 'GOOD_MOD')
      }
    })

    expect(attempts).toBe(2)
    expect(res.downloaded).toEqual(['mods/flaky.jar'])
  })
})
