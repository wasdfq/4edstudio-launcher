import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import {
  assertSafeBasename,
  listInstalledMods,
  listScreenshots,
  validateLauncherPaths
} from '../src/main/game-browser'
import { getLauncherPaths } from '../src/main/paths'

function buildStoredZip(files: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8')
    const comp = zlib.deflateRawSync(file.data)
    const lfh = Buffer.alloc(30)
    lfh.writeUInt32LE(0x04034b50, 0)
    lfh.writeUInt16LE(20, 4)
    lfh.writeUInt16LE(8, 8) // DEFLATE
    lfh.writeUInt32LE(comp.length, 18)
    lfh.writeUInt32LE(file.data.length, 22)
    lfh.writeUInt16LE(nameBuf.length, 26)
    localParts.push(lfh, nameBuf, comp)

    const cdh = Buffer.alloc(46)
    cdh.writeUInt32LE(0x02014b50, 0)
    cdh.writeUInt16LE(20, 4)
    cdh.writeUInt16LE(20, 6)
    cdh.writeUInt16LE(8, 10)
    cdh.writeUInt32LE(comp.length, 20)
    cdh.writeUInt32LE(file.data.length, 24)
    cdh.writeUInt16LE(nameBuf.length, 28)
    cdh.writeUInt32LE(offset, 42)
    centralParts.push(cdh, nameBuf)

    offset += 30 + nameBuf.length + comp.length
  }

  const cdBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)

  return Buffer.concat([...localParts, cdBuf, eocd])
}

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-browse-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('game-browser', () => {
  it('lists installed .jar mods sorted alphabetically and ignores non-jar files', async () => {
    const gameDir = await makeTempDir()
    await fs.mkdir(path.join(gameDir, 'mods'), { recursive: true })
    await fs.writeFile(path.join(gameDir, 'mods/sodium.jar'), 'JAR_A')
    await fs.writeFile(path.join(gameDir, 'mods/fabric-api.jar'), 'JAR_B')
    await fs.writeFile(path.join(gameDir, 'mods/readme.txt'), 'IGNORE')

    const mods = await listInstalledMods(gameDir)
    expect(mods.map((m) => m.fileName)).toEqual(['fabric-api.jar', 'sodium.jar'])
  })

  it('lists screenshots newest first as PNG data URLs and blocks traversal names', async () => {
    const gameDir = await makeTempDir()
    await fs.mkdir(path.join(gameDir, 'screenshots'), { recursive: true })
    await fs.writeFile(path.join(gameDir, 'screenshots/old.png'), Buffer.from([137, 80, 78, 71]))
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(path.join(gameDir, 'screenshots/new.png'), Buffer.from([137, 80, 78, 71]))

    const shots = await listScreenshots(gameDir)
    expect(shots.map((s) => s.fileName)).toEqual(['new.png', 'old.png'])
    expect(shots[0].dataUrl.startsWith('data:image/png;base64,')).toBe(true)

    expect(() => assertSafeBasename('../secret.png')).toThrow()
    expect(() => assertSafeBasename('sub/file.png')).toThrow()
    expect(assertSafeBasename('2026-12-29.png')).toBe('2026-12-29.png')
  })

  it('validates gameDir and minecraftDir existence cleanly', async () => {
    const userData = await makeTempDir()
    const paths = getLauncherPaths(userData, path.join(userData, 'missing-mc'))
    await fs.mkdir(paths.gameDir, { recursive: true })

    const status = await validateLauncherPaths(paths, '', 'win32')
    expect(status.gameDirExists).toBe(true)
    expect(status.minecraftDirValid).toBe(false)
  })

  it('extracts displayName, version, and PNG icon data URLs from Fabric and Forge JARs', async () => {
    const gameDir = await makeTempDir()
    const modsDir = path.join(gameDir, 'mods')
    await fs.mkdir(modsDir, { recursive: true })

    const fakePng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])

    const fabricJar = buildStoredZip([
      {
        name: 'fabric.mod.json',
        data: Buffer.from(
          JSON.stringify({
            id: 'coolmod',
            name: 'Cool Fabric Mod',
            version: '1.2.3',
            icon: 'assets/coolmod/icon.png'
          }),
          'utf8'
        )
      },
      { name: 'assets/coolmod/icon.png', data: fakePng }
    ])
    await fs.writeFile(path.join(modsDir, 'a-fabric.jar'), fabricJar)

    const forgeJar = buildStoredZip([
      {
        name: 'META-INF/mods.toml',
        data: Buffer.from(
          'modLoader="javafml"\n[[mods]]\nmodId="myforge"\ndisplayName="My Forge Mod"\nversion="2.0.0"\nlogoFile="logo.png"\n',
          'utf8'
        )
      },
      { name: 'logo.png', data: fakePng }
    ])
    await fs.writeFile(path.join(modsDir, 'b-forge.jar'), forgeJar)

    const mods = await listInstalledMods(gameDir)
    expect(mods).toHaveLength(2)
    expect(mods[0]).toMatchObject({
      fileName: 'a-fabric.jar',
      displayName: 'Cool Fabric Mod',
      version: '1.2.3'
    })
    expect(mods[0].iconDataUrl).toBe(`data:image/png;base64,${fakePng.toString('base64')}`)
    expect(mods[1]).toMatchObject({
      fileName: 'b-forge.jar',
      displayName: 'My Forge Mod',
      version: '2.0.0'
    })
    expect(mods[1].iconDataUrl).toBe(`data:image/png;base64,${fakePng.toString('base64')}`)
  })
})
