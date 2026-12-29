import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  encodeServersDat,
  readServersDat,
  upsertPinnedServer
} from '../src/main/nbt-servers'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-nbt-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('nbt servers.dat', () => {
  it('returns empty list when servers.dat does not exist and creates valid file on upsert', async () => {
    const dir = await makeTempDir()
    const file = path.join(dir, 'servers.dat')

    expect(await readServersDat(file)).toEqual([])

    await upsertPinnedServer(file, {
      name: 'Project 4Edstudio RP',
      host: 'play.4edstudio.net',
      port: 25565
    })

    const servers = await readServersDat(file)
    expect(servers).toHaveLength(1)
    expect(servers[0]).toMatchObject({
      name: 'Project 4Edstudio RP',
      ip: 'play.4edstudio.net',
      acceptTextures: 1
    })
  })

  it('pins 4Edstudio at index 0 while preserving existing servers and NBT tags', async () => {
    const dir = await makeTempDir()
    const file = path.join(dir, 'servers.dat')

    const seed = encodeServersDat([
      {
        name: 'Hypixel',
        ip: 'mc.hypixel.net',
        icon: 'AAAABBBBCCCC',
        acceptTextures: 0,
        hidden: 0
      },
      {
        name: 'Friends SMP',
        ip: 'smp.example.com:25570',
        acceptTextures: 1
      }
    ])
    await fs.writeFile(file, seed)

    await upsertPinnedServer(file, {
      name: 'Project 4Edstudio RP',
      host: 'rp.4edstudio.net',
      port: 25580
    })

    const servers = await readServersDat(file)
    expect(servers).toHaveLength(3)
    expect(servers[0]).toMatchObject({ name: 'Project 4Edstudio RP', ip: 'rp.4edstudio.net:25580' })
    expect(servers[1]).toMatchObject({
      name: 'Hypixel',
      ip: 'mc.hypixel.net',
      icon: 'AAAABBBBCCCC',
      acceptTextures: 0,
      hidden: 0
    })
    expect(servers[2]).toMatchObject({
      name: 'Friends SMP',
      ip: 'smp.example.com:25570',
      acceptTextures: 1
    })
  })

  it('is idempotent and updates address in place when run repeatedly', async () => {
    const dir = await makeTempDir()
    const file = path.join(dir, 'servers.dat')

    await upsertPinnedServer(file, {
      name: 'Project 4Edstudio RP',
      host: 'old.4edstudio.net',
      port: 25565
    })
    await upsertPinnedServer(file, {
      name: 'Project 4Edstudio RP',
      host: 'new.4edstudio.net',
      port: 25575
    })

    const servers = await readServersDat(file)
    expect(servers).toHaveLength(1)
    expect(servers[0].ip).toBe('new.4edstudio.net:25575')
  })

  it('recovers gracefully from corrupt servers.dat by backing it up', async () => {
    const dir = await makeTempDir()
    const file = path.join(dir, 'servers.dat')
    await fs.writeFile(file, Buffer.from([0x99, 0x01, 0x02]))

    await upsertPinnedServer(file, {
      name: 'Project 4Edstudio RP',
      host: 'play.4edstudio.net',
      port: 25565
    })

    const servers = await readServersDat(file)
    expect(servers).toHaveLength(1)
    expect(servers[0].name).toBe('Project 4Edstudio RP')

    const backupExists = await fs
      .access(`${file}.corrupt.bak`)
      .then(() => true)
      .catch(() => false)
    expect(backupExists).toBe(true)
  })
})
