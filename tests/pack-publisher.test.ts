import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildManifest, toReleaseAssetName } from '../tools/pack-publisher/index'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-pub-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('pack-publisher', () => {
  it('avoids release asset name collisions for identical basenames in different subdirectories', async () => {
    const sourceDir = await makeTempDir()
    await fs.mkdir(path.join(sourceDir, 'sync/config/a'), { recursive: true })
    await fs.mkdir(path.join(sourceDir, 'sync/config/b'), { recursive: true })
    await fs.writeFile(path.join(sourceDir, 'sync/config/a/settings.json'), '{"a":1}')
    await fs.writeFile(path.join(sourceDir, 'sync/config/b/settings.json'), '{"b":2}')

    const nameA = toReleaseAssetName('config/a/settings.json')
    const nameB = toReleaseAssetName('config/b/settings.json')
    expect(nameA).not.toBe(nameB)

    const { manifest, assetsToUpload } = await buildManifest({
      version: '1.0.0',
      repo: '4Edstudio/4edstudio-pack',
      sourceDir
    })

    expect(assetsToUpload).toHaveLength(2)
    expect(manifest.files).toHaveLength(2)
    const urls = manifest.files.map((f) => f.url)
    expect(new Set(urls).size).toBe(2)
    expect(urls[0]).toContain('/releases/download/pack-1.0.0/')
  })

  it('assigns sync vs seed-once policies, computes exact sha256, and merges external-mods.json', async () => {
    const sourceDir = await makeTempDir()
    await fs.mkdir(path.join(sourceDir, 'sync/mods'), { recursive: true })
    await fs.mkdir(path.join(sourceDir, 'seed/config/voicechat'), { recursive: true })

    await fs.writeFile(path.join(sourceDir, 'sync/mods/core.jar'), 'CORE_JAR_BYTES')
    await fs.writeFile(path.join(sourceDir, 'seed/config/voicechat/client.properties'), 'vol=100')

    const extSha = createHash('sha256').update('EXT').digest('hex')
    await fs.writeFile(
      path.join(sourceDir, 'external-mods.json'),
      JSON.stringify([
        {
          path: 'mods/sodium.jar',
          sha256: extSha,
          size: 9999,
          policy: 'sync',
          url: 'https://cdn.modrinth.com/data/sodium/sodium.jar'
        }
      ])
    )

    const { manifest } = await buildManifest({
      version: '2.1.0',
      repo: '4Edstudio/4edstudio-pack',
      sourceDir
    })

    const byPath = new Map(manifest.files.map((f) => [f.path, f]))
    expect(byPath.get('mods/core.jar')?.policy).toBe('sync')
    expect(byPath.get('mods/core.jar')?.sha256).toBe(
      createHash('sha256').update('CORE_JAR_BYTES').digest('hex')
    )
    expect(byPath.get('config/voicechat/client.properties')?.policy).toBe('seed-once')
    expect(byPath.get('mods/sodium.jar')?.url).toBe('https://cdn.modrinth.com/data/sodium/sodium.jar')
  })
})
