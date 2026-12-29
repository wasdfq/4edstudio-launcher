import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ensureJavaRuntime,
  getAdoptiumPlatform,
  parseAdoptiumLatestResponse
} from '../src/main/java-manager'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-java-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('java-manager', () => {
  it('maps Windows and macOS architectures for Adoptium API', () => {
    expect(getAdoptiumPlatform('win32', 'x64')).toEqual({ os: 'windows', arch: 'x64' })
    expect(getAdoptiumPlatform('darwin', 'arm64')).toEqual({ os: 'mac', arch: 'aarch64' })
    expect(getAdoptiumPlatform('darwin', 'x64')).toEqual({ os: 'mac', arch: 'x64' })
  })

  it('parses Adoptium latest response', () => {
    const asset = parseAdoptiumLatestResponse([
      {
        binary: {
          package: {
            link: 'https://github.com/adoptium/jre.zip',
            checksum: 'ABCDEF' + '0'.repeat(58),
            name: 'OpenJDK17U-jre.zip',
            size: 42000000
          }
        }
      }
    ])
    expect(asset.fileName).toBe('OpenJDK17U-jre.zip')
    expect(asset.sha256).toBe('abcdef' + '0'.repeat(58))
  })

  it('reuses cached Java runtime without hitting network', async () => {
    const dir = await makeTempDir()
    const binDir = path.join(dir, 'java-17', 'jdk-17.0.10', 'bin')
    await fs.mkdir(binDir, { recursive: true })
    await fs.writeFile(path.join(binDir, 'java.exe'), 'FAKE')
    await fs.writeFile(path.join(binDir, 'javaw.exe'), 'FAKE')

    let fetched = false
    const result = await ensureJavaRuntime({
      javaVersion: 17,
      runtimesDir: dir,
      platform: 'win32',
      arch: 'x64',
      fetchImpl: (async () => {
        fetched = true
        throw new Error('should not fetch')
      }) as typeof fetch
    })

    expect(fetched).toBe(false)
    expect(result.javawExec.endsWith('javaw.exe')).toBe(true)
  })

  it('rejects downloaded Java archive when SHA-256 checksum mismatches', async () => {
    const dir = await makeTempDir()
    const expectedSha = createHash('sha256').update('EXPECTED').digest('hex')

    const mockFetch = (async (url: string | URL) => {
      const s = String(url)
      if (s.includes('api.adoptium.net')) {
        return new Response(
          JSON.stringify([
            {
              binary: {
                package: {
                  link: 'https://download.test/jre.zip',
                  checksum: expectedSha,
                  name: 'jre.zip',
                  size: 10
                }
              }
            }
          ]),
          { status: 200 }
        )
      }
      return new Response(new Uint8Array(Buffer.from('TAMPERED')), { status: 200 })
    }) as typeof fetch

    await expect(
      ensureJavaRuntime({
        javaVersion: 21,
        runtimesDir: dir,
        platform: 'win32',
        arch: 'x64',
        fetchImpl: mockFetch
      })
    ).rejects.toThrow(/checksum mismatch/i)
  })
})
