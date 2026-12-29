import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  assertSafeBasename,
  listInstalledMods,
  listScreenshots,
  validateLauncherPaths
} from '../src/main/game-browser'
import { getLauncherPaths } from '../src/main/paths'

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
})
