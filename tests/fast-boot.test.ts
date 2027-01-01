import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  canUseFastBoot,
  clearFastBootCache,
  computeManifestFingerprint,
  computeRuntimeKey,
  computeServerKey,
  writeFastBootCache
} from '../src/main/fast-boot'
import type { PackManifest, RuntimeConfig, ServerConfig } from '../src/shared/types'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-fastboot-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

const runtime: RuntimeConfig = {
  minecraftVersion: '1.21.1',
  modLoader: 'neoforge',
  loaderVersion: '21.1.269',
  javaVersion: 21
}

const server: ServerConfig = {
  name: 'Project 4Edstudio',
  host: 'play.4edstudio.net',
  port: 25565,
  pinToServerList: true
}

const versionId = 'neoforge-21.1.269'

interface Fixture {
  cacheFile: string
  gameDir: string
  minecraftDir: string
  javaExec: string
  manifest: PackManifest
}

async function setupValidFixture(): Promise<Fixture> {
  const root = await makeTempDir()
  const cacheFile = path.join(root, 'cache', 'fastboot-cache.json')
  const gameDir = path.join(root, 'game')
  const minecraftDir = path.join(root, '.minecraft')
  const javaExec = path.join(root, 'runtimes', 'java.exe')

  await fs.mkdir(path.dirname(javaExec), { recursive: true })
  await fs.writeFile(javaExec, 'fake-java', 'utf8')

  const versionJson = path.join(minecraftDir, 'versions', versionId, `${versionId}.json`)
  await fs.mkdir(path.dirname(versionJson), { recursive: true })
  await fs.writeFile(versionJson, '{}', 'utf8')

  await fs.mkdir(path.join(minecraftDir, 'assets', 'indexes'), { recursive: true })
  await fs.mkdir(path.join(minecraftDir, 'assets', 'objects'), { recursive: true })

  await fs.mkdir(path.join(gameDir, 'mods'), { recursive: true })
  await fs.writeFile(path.join(gameDir, 'mods', 'alpha.jar'), '123456', 'utf8')

  await fs.mkdir(path.join(gameDir, 'config'), { recursive: true })
  // User edited seed-once config to a different size — should still hit Fast-Boot!
  await fs.writeFile(path.join(gameDir, 'config', 'custom.toml'), 'player-custom-value=true', 'utf8')

  await fs.writeFile(path.join(gameDir, 'servers.dat'), 'nbt', 'utf8')

  const manifest: PackManifest = {
    packVersion: '2.0.2',
    generatedAt: '2027-01-01T00:00:00Z',
    managedDirs: ['mods'],
    preservedPaths: ['options.txt'],
    files: [
      {
        path: 'mods/alpha.jar',
        sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        size: 6,
        policy: 'sync',
        url: 'https://example.com/alpha.jar'
      },
      {
        path: 'config/custom.toml',
        sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        size: 5,
        policy: 'seed-once',
        url: 'https://example.com/custom.toml'
      }
    ]
  }

  return { cacheFile, gameDir, minecraftDir, javaExec, manifest }
}

async function seedCache(fix: Fixture, overrides?: Partial<{ runtime: RuntimeConfig; manifest: PackManifest; server: ServerConfig }>): Promise<void> {
  await writeFastBootCache(fix.cacheFile, {
    runtimeKey: computeRuntimeKey(overrides?.runtime ?? runtime),
    manifestFingerprint: computeManifestFingerprint(overrides?.manifest ?? fix.manifest),
    packVersion: (overrides?.manifest ?? fix.manifest).packVersion,
    versionId,
    minecraftDir: fix.minecraftDir,
    gameDir: fix.gameDir,
    javaExec: fix.javaExec,
    serverKey: computeServerKey(overrides?.server ?? server)
  })
}

describe('fast-boot', () => {
  it('returns miss when cache file does not exist', async () => {
    const fix = await setupValidFixture()
    const res = await canUseFastBoot({
      cacheFile: fix.cacheFile,
      gameDir: fix.gameDir,
      minecraftDir: fix.minecraftDir,
      javaExec: fix.javaExec,
      runtime,
      manifest: fix.manifest,
      server
    })
    expect(res.hit).toBe(false)
  })

  it('returns hit when runtime, manifest, assets, sync sizes, seed-once existence, and servers.dat match', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)

    const res = await canUseFastBoot({
      cacheFile: fix.cacheFile,
      gameDir: fix.gameDir,
      minecraftDir: fix.minecraftDir,
      javaExec: fix.javaExec,
      runtime,
      manifest: fix.manifest,
      server
    })
    expect(res).toEqual({ hit: true, versionId, serverReady: true })
  })

  it('invalidates when runtime changes', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)

    for (const mutated of [
      { ...runtime, minecraftVersion: '1.21.4' },
      { ...runtime, modLoader: 'fabric' as const },
      { ...runtime, loaderVersion: '21.1.270' },
      { ...runtime, javaVersion: 25 }
    ]) {
      const res = await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime: mutated,
        manifest: fix.manifest,
        server
      })
      expect(res).toEqual({ hit: false, reason: 'runtime-changed' })
    }
  })

  it('invalidates when packVersion or manifest file metadata changes without version bump', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)

    const bumpVersion: PackManifest = { ...fix.manifest, packVersion: '2.0.3' }
    expect(
      await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime,
        manifest: bumpVersion,
        server
      })
    ).toEqual({ hit: false, reason: 'manifest-changed' })

    const silentEdit: PackManifest = {
      ...fix.manifest,
      files: [
        { ...fix.manifest.files[0], sha256: 'c'.repeat(64) },
        fix.manifest.files[1]
      ]
    }
    expect(
      await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime,
        manifest: silentEdit,
        server
      })
    ).toEqual({ hit: false, reason: 'manifest-changed' })
  })

  it('invalidates when a synced file is deleted or resized', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)

    await fs.writeFile(path.join(fix.gameDir, 'mods', 'alpha.jar'), '123456789', 'utf8')
    expect(
      await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime,
        manifest: fix.manifest,
        server
      })
    ).toEqual({ hit: false, reason: 'file-size-mismatch' })

    await fs.rm(path.join(fix.gameDir, 'mods', 'alpha.jar'))
    expect(
      await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime,
        manifest: fix.manifest,
        server
      })
    ).toEqual({ hit: false, reason: 'file-missing' })
  })

  it('invalidates when an extra stray file is dropped into managedDirs', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)

    await fs.writeFile(path.join(fix.gameDir, 'mods', 'stray-extra.jar'), 'bad', 'utf8')
    const res = await canUseFastBoot({
      cacheFile: fix.cacheFile,
      gameDir: fix.gameDir,
      minecraftDir: fix.minecraftDir,
      javaExec: fix.javaExec,
      runtime,
      manifest: fix.manifest,
      server
    })
    expect(res).toEqual({ hit: false, reason: 'stray-managed-file' })
  })

  it('returns hit with serverReady false when servers.dat is missing or server config changes', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)

    await fs.rm(path.join(fix.gameDir, 'servers.dat'))
    expect(
      await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime,
        manifest: fix.manifest,
        server
      })
    ).toEqual({ hit: true, versionId, serverReady: false })

    await fs.writeFile(path.join(fix.gameDir, 'servers.dat'), 'nbt', 'utf8')
    expect(
      await canUseFastBoot({
        cacheFile: fix.cacheFile,
        gameDir: fix.gameDir,
        minecraftDir: fix.minecraftDir,
        javaExec: fix.javaExec,
        runtime,
        manifest: fix.manifest,
        server: { ...server, host: 'new.4edstudio.net' }
      })
    ).toEqual({ hit: true, versionId, serverReady: false })
  })

  it('clears cache cleanly', async () => {
    const fix = await setupValidFixture()
    await seedCache(fix)
    await clearFastBootCache(fix.cacheFile)
    const res = await canUseFastBoot({
      cacheFile: fix.cacheFile,
      gameDir: fix.gameDir,
      minecraftDir: fix.minecraftDir,
      javaExec: fix.javaExec,
      runtime,
      manifest: fix.manifest,
      server
    })
    expect(res.hit).toBe(false)
  })
})
