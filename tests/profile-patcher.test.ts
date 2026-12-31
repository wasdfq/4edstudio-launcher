import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  PROFILE_KEY,
  closeOfficialLauncher,
  detectActivePlayerName,
  formatDashedUuid,
  isOfficialLauncherRunning,
  lookupOfficialMinecraftProfile,
  offlineUuidForName,
  resolveEffectivePlayer,
  resolveOrCreatePlayerProfile,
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

  it('falls back to microsoft store accounts, authenticationDatabase, and newest usercache entry without leaking tokens', async () => {
    const dir = await makeTempDir()
    const accPath = path.join(dir, 'launcher_accounts.json')

    // 1. Microsoft Store accounts file
    await fs.writeFile(
      path.join(dir, 'launcher_accounts_microsoft_store.json'),
      JSON.stringify({
        activeAccountLocalId: 'ms-1',
        accounts: {
          'ms-1': {
            accessToken: 'MS_SECRET_TOKEN',
            minecraftProfile: { id: 'ms-uuid-1', name: 'StorePlayer' }
          }
        }
      }),
      'utf8'
    )
    const msPlayer = await detectActivePlayerName(accPath)
    expect(msPlayer).toEqual({ name: 'StorePlayer', uuid: 'ms-uuid-1' })
    expect(Object.keys(msPlayer!)).toEqual(['name', 'uuid'])

    await fs.rm(path.join(dir, 'launcher_accounts_microsoft_store.json'))

    // 2. Legacy authenticationDatabase inside launcher_profiles.json
    await fs.writeFile(
      path.join(dir, 'launcher_profiles.json'),
      JSON.stringify({
        authenticationDatabase: {
          'legacy-acc': {
            accessToken: 'LEGACY_SECRET_TOKEN',
            profiles: {
              'legacy-uuid': { displayName: 'LegacyPlayer' }
            }
          }
        }
      }),
      'utf8'
    )
    const legacyPlayer = await detectActivePlayerName(accPath)
    expect(legacyPlayer).toEqual({ name: 'LegacyPlayer', uuid: 'legacy-uuid' })
    expect(Object.keys(legacyPlayer!)).toEqual(['name', 'uuid'])

    await fs.rm(path.join(dir, 'launcher_profiles.json'))

    // 3. usercache.json newest entry
    await fs.writeFile(
      path.join(dir, 'usercache.json'),
      JSON.stringify([
        { name: 'OlderUser', uuid: 'old-u', expiresOn: '2026-01-01 00:00:00 +0000' },
        { name: 'NewestUser', uuid: 'new-u', expiresOn: '2026-12-20 12:00:00 +0000' },
        { name: 'BadDate', uuid: 'bad-u', expiresOn: 'not-a-date' }
      ]),
      'utf8'
    )
    const cachedPlayer = await detectActivePlayerName(accPath)
    expect(cachedPlayer).toEqual({ name: 'NewestUser', uuid: 'new-u' })
    expect(Object.keys(cachedPlayer!)).toEqual(['name', 'uuid'])
  })

  it('resolves effective player preferring manual IGN and formats UUIDs', () => {
    expect(formatDashedUuid('8667BA71B85A4004AF54457A9734EED7')).toBe(
      '8667ba71-b85a-4004-af54-457a9734eed7'
    )
    expect(formatDashedUuid('already-custom')).toBe('already-custom')

    expect(
      resolveEffectivePlayer(
        { name: 'OfficialOne', uuid: 'u1' },
        { name: 'ManualOne', uuid: 'u2' }
      )
    ).toEqual({ name: 'ManualOne', uuid: 'u2', source: 'manual' })

    expect(resolveEffectivePlayer({ name: 'OfficialOne', uuid: 'u1' }, null)).toEqual({
      name: 'OfficialOne',
      uuid: 'u1',
      source: 'official'
    })

    expect(resolveEffectivePlayer(null, null)).toBeNull()
  })

  it('verifies official Minecraft usernames via Mojang API with validation and error handling', async () => {
    // Invalid chars/length rejected without calling fetch
    let called = false
    const invalid = await lookupOfficialMinecraftProfile('ab!', (async () => {
      called = true
      throw new Error('should not call')
    }) as typeof fetch)
    expect(invalid.ok).toBe(false)
    expect(called).toBe(false)

    // 200 success with dashed UUID
    const ok = await lookupOfficialMinecraftProfile('NatsuRP', (async () => ({
      status: 200,
      json: async () => ({ id: '8667ba71b85a4004af54457a9734eed7', name: 'NatsuRP' })
    })) as unknown as typeof fetch)
    expect(ok).toEqual({
      ok: true,
      player: {
        name: 'NatsuRP',
        uuid: '8667ba71-b85a-4004-af54-457a9734eed7',
        source: 'manual'
      }
    })

    // 404 not found
    const missing = await lookupOfficialMinecraftProfile('NoSuchName123', (async () => ({
      status: 404
    })) as unknown as typeof fetch)
    expect(missing.ok).toBe(false)
    expect(missing.error).toContain('NoSuchName123')

    // Network failure
    const offline = await lookupOfficialMinecraftProfile('NatsuRP', (async () => {
      throw new Error('ECONNRESET')
    }) as unknown as typeof fetch)
    expect(offline.ok).toBe(false)
    expect(offline.error).toContain('Mojang API')
  })

  it('generates deterministic offline UUID v3 and allows RP profile creation when Mojang misses or is offline', async () => {
    const u1 = offlineUuidForName('NatsuRP')
    const u2 = offlineUuidForName('NatsuRP')
    expect(u1).toBe(u2)
    expect(u1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)

    // Valid Mojang account -> source: manual with real UUID
    const mojangOk = await resolveOrCreatePlayerProfile('NatsuRP', (async () => ({
      status: 200,
      json: async () => ({ id: '8667ba71b85a4004af54457a9734eed7', name: 'NatsuRP' })
    })) as unknown as typeof fetch)
    expect(mojangOk).toEqual({
      ok: true,
      player: {
        name: 'NatsuRP',
        uuid: '8667ba71-b85a-4004-af54-457a9734eed7',
        source: 'manual'
      }
    })

    // Custom RP name not found on Mojang -> falls back to offline RP profile cleanly
    const rpFallback = await resolveOrCreatePlayerProfile('CustomRP_01', (async () => ({
      status: 404
    })) as unknown as typeof fetch)
    expect(rpFallback.ok).toBe(true)
    expect(rpFallback.player).toEqual({
      name: 'CustomRP_01',
      uuid: offlineUuidForName('CustomRP_01'),
      source: 'offline'
    })
    expect(
      resolveEffectivePlayer({ name: 'OfficialOne', uuid: 'u1' }, rpFallback.player!)?.source
    ).toBe('offline')

    // Invalid username rejected
    const bad = await resolveOrCreatePlayerProfile('a!')
    expect(bad.ok).toBe(false)
  })
})
