import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  PROFILE_KEY,
  closeOfficialLauncher,
  detectActivePlayerName,
  isOfficialLauncherRunning,
  upsertMinecraftProfile
} from '../src/main/profile-patcher'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-prof-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('profile-patcher', () => {
  it('creates fresh launcher_profiles.json when missing', async () => {
    const dir = await makeTempDir()
    const profilesPath = path.join(dir, 'launcher_profiles.json')
    const now = new Date('2026-12-29T13:00:00.000Z')

    await upsertMinecraftProfile(profilesPath, {
      name: 'Project 4Edstudio',
      versionId: 'fabric-loader-0.16.9-1.20.1',
      gameDir: path.join(dir, 'game'),
      javaDir: path.join(dir, 'runtimes', 'java-17', 'bin', 'javaw.exe'),
      javaArgs: '-Xmx6G -Xms2G',
      iconDataUri: 'data:image/png;base64,AAAA',
      now
    })

    const saved = JSON.parse(await fs.readFile(profilesPath, 'utf8'))
    expect(saved.version).toBe(3)
    expect(saved.profiles[PROFILE_KEY]).toMatchObject({
      name: 'Project 4Edstudio',
      type: 'custom',
      lastVersionId: 'fabric-loader-0.16.9-1.20.1',
      javaArgs: '-Xmx6G -Xms2G',
      icon: 'data:image/png;base64,AAAA',
      lastUsed: '2026-12-29T13:00:00.000Z'
    })
  })

  it('preserves existing profiles, creates .bak backup, and updates 4Edstudio profile', async () => {
    const dir = await makeTempDir()
    const profilesPath = path.join(dir, 'launcher_profiles.json')

    await fs.writeFile(
      profilesPath,
      JSON.stringify({
        profiles: {
          vanilla_survival: {
            name: 'My Survival',
            lastVersionId: '1.21.1',
            type: 'latest-release'
          }
        },
        settings: { soundOn: true },
        version: 3
      }),
      'utf8'
    )

    await upsertMinecraftProfile(profilesPath, {
      name: 'Project 4Edstudio',
      versionId: '1.20.1-forge-47.3.0',
      gameDir: path.join(dir, 'game'),
      javaArgs: '-Xmx8G',
      iconDataUri: 'data:image/png;base64,BBBB'
    })

    const saved = JSON.parse(await fs.readFile(profilesPath, 'utf8'))
    expect(saved.settings.soundOn).toBe(true)
    expect(saved.profiles.vanilla_survival.name).toBe('My Survival')
    expect(saved.profiles[PROFILE_KEY].lastVersionId).toBe('1.20.1-forge-47.3.0')

    const bak = JSON.parse(await fs.readFile(`${profilesPath}.bak`, 'utf8'))
    expect(bak.profiles[PROFILE_KEY]).toBeUndefined()
  })

  it('recovers from corrupt launcher_profiles.json with .corrupt.bak', async () => {
    const dir = await makeTempDir()
    const profilesPath = path.join(dir, 'launcher_profiles.json')
    await fs.writeFile(profilesPath, '{ not valid json', 'utf8')

    await upsertMinecraftProfile(profilesPath, {
      name: 'Project 4Edstudio',
      versionId: '1.20.1',
      gameDir: path.join(dir, 'game'),
      javaArgs: '-Xmx4G',
      iconDataUri: 'data:image/png;base64,CCCC'
    })

    const saved = JSON.parse(await fs.readFile(profilesPath, 'utf8'))
    expect(saved.profiles[PROFILE_KEY].name).toBe('Project 4Edstudio')
    expect(await fs.readFile(`${profilesPath}.corrupt.bak`, 'utf8')).toBe('{ not valid json')
  })

  it('reads only active player name and uuid without exposing auth tokens', async () => {
    const dir = await makeTempDir()
    const accPath = path.join(dir, 'launcher_accounts.json')
    await fs.writeFile(
      accPath,
      JSON.stringify({
        activeAccountLocalId: 'acc-2',
        accounts: {
          'acc-1': {
            accessToken: 'SECRET_TOKEN_1',
            minecraftProfile: { id: 'uuid-1', name: 'OldPlayer' }
          },
          'acc-2': {
            accessToken: 'SECRET_TOKEN_2',
            minecraftProfile: { id: 'uuid-2', name: 'NatsuRP' }
          }
        }
      }),
      'utf8'
    )

    const player = await detectActivePlayerName(accPath)
    expect(player).toEqual({ name: 'NatsuRP', uuid: 'uuid-2' })
    expect(Object.keys(player!)).toEqual(['name', 'uuid'])
  })

  it('detects Official Minecraft Launcher running on Windows and macOS without matching java', async () => {
    const winRunning = await isOfficialLauncherRunning('win32', async () => ({
      stdout: '"javaw.exe","1234","Console","1","500,000 K"\r\n"MinecraftLauncher.exe","5678","Console","1","90,000 K"\r\n',
      stderr: '',
      exitCode: 0
    }))
    expect(winRunning).toBe(true)

    const winJavaOnly = await isOfficialLauncherRunning('win32', async () => ({
      stdout: '"javaw.exe","1234","Console","1","500,000 K"\r\n',
      stderr: '',
      exitCode: 0
    }))
    expect(winJavaOnly).toBe(false)

    const macCalls: string[] = []
    const macRunning = await isOfficialLauncherRunning('darwin', async (cmd, args) => {
      macCalls.push(`${cmd} ${args.join(' ')}`)
      return { stdout: '4321\n', stderr: '', exitCode: 0 }
    })
    expect(macRunning).toBe(true)
    expect(macCalls[0]).toBe('pgrep -f Minecraft.app/Contents/MacOS')

    const macClosedCalls: string[] = []
    const macClosed = await closeOfficialLauncher('darwin', async (cmd, args) => {
      macClosedCalls.push(`${cmd} ${args.join(' ')}`)
      return { stdout: '', stderr: '', exitCode: 0 }
    })
    expect(macClosed).toBe(true)
    expect(macClosedCalls[0]).toBe('pkill -f Minecraft.app/Contents/MacOS')

    const killedCommands: string[] = []
    const closed = await closeOfficialLauncher('win32', async (cmd, args) => {
      killedCommands.push(`${cmd} ${args.join(' ')}`)
      return { stdout: '', stderr: '', exitCode: 0 }
    })
    expect(closed).toBe(true)
    expect(killedCommands.every((c) => !c.toLowerCase().includes('java'))).toBe(true)
  })
})
