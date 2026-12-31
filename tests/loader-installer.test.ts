import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { ResolvedLibrary, ResolvedVersion } from '@xmcl/core'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ensureMinecraftAssets,
  installLibrariesInBatches
} from '../src/main/loader-installer'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-loader-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

function sha1(buf: Buffer): string {
  return createHash('sha1').update(buf).digest('hex')
}

function makeFakeLibraries(count: number): ResolvedLibrary[] {
  return Array.from({ length: count }, (_, idx) => ({
    name: `com.example:lib-${idx}:1.0.0`,
    download: {
      url: `https://example.com/lib-${idx}.jar`,
      path: `com/example/lib-${idx}/1.0.0/lib-${idx}-1.0.0.jar`,
      sha1: '0'.repeat(40),
      size: 100
    }
  })) as unknown as ResolvedLibrary[]
}

describe('loader-installer', () => {
  it('splits libraries into sequential batches and emits progress', async () => {
    const libs = makeFakeLibraries(15)
    const batchSizes: number[] = []
    const progressCalls: Array<{ message: string; percent?: number }> = []

    await installLibrariesInBatches(
      { libraries: libs, minecraftDirectory: 'C:\\fake\\.minecraft' },
      {
        batchSize: 6,
        maxAttempts: 3,
        sleep: async () => undefined,
        onProgress: (message, percent) => progressCalls.push({ message, percent }),
        installBatch: async (slice) => {
          batchSizes.push(slice.length)
        }
      }
    )

    expect(batchSizes).toEqual([6, 6, 3])
    expect(progressCalls).toHaveLength(3)
    expect(progressCalls[0].message).toContain('6/15')
    expect(progressCalls[1].message).toContain('12/15')
    expect(progressCalls[2].message).toContain('15/15')
    expect(progressCalls[2].percent).toBe(98)
  })

  it('retries a transiently failing batch and succeeds within maxAttempts', async () => {
    const libs = makeFakeLibraries(6)
    let attempts = 0
    const delays: number[] = []

    await installLibrariesInBatches(
      { libraries: libs, minecraftDirectory: 'C:\\fake\\.minecraft' },
      {
        batchSize: 6,
        maxAttempts: 3,
        sleep: async (ms) => {
          delays.push(ms)
        },
        installBatch: async () => {
          attempts += 1
          if (attempts < 3) {
            throw new Error(`transient failure ${attempts}`)
          }
        }
      }
    )

    expect(attempts).toBe(3)
    expect(delays).toEqual([1200, 2400])
  })

  it('throws after exhausting maxAttempts', async () => {
    const libs = makeFakeLibraries(4)
    let attempts = 0

    await expect(
      installLibrariesInBatches(
        { libraries: libs, minecraftDirectory: 'C:\\fake\\.minecraft' },
        {
          batchSize: 6,
          maxAttempts: 3,
          sleep: async () => undefined,
          installBatch: async () => {
            attempts += 1
            throw new Error('persistent failure')
          }
        }
      )
    ).rejects.toThrow('persistent failure')

    expect(attempts).toBe(3)
  })

  it('ensureMinecraftAssets skips cached files, downloads missing with SHA-1 and concurrency cap', async () => {
    const mcDir = await makeTempDir()
    const cachedBuf = Buffer.from('cached-audio-content')
    const cachedHash = sha1(cachedBuf)
    const missingBufA = Buffer.from('asset-a-bytes')
    const missingHashA = sha1(missingBufA)
    const missingBufB = Buffer.from('asset-b-bytes')
    const missingHashB = sha1(missingBufB)

    const cachedPath = path.join(mcDir, 'assets', 'objects', cachedHash.slice(0, 2), cachedHash)
    await fs.mkdir(path.dirname(cachedPath), { recursive: true })
    await fs.writeFile(cachedPath, cachedBuf)

    const indexJson = JSON.stringify({
      objects: {
        'sounds/cached.ogg': { hash: cachedHash, size: cachedBuf.length },
        'sounds/a.ogg': { hash: missingHashA, size: missingBufA.length },
        'sounds/b.ogg': { hash: missingHashB, size: missingBufB.length }
      }
    })
    const indexHash = sha1(Buffer.from(indexJson))

    const resolved = {
      minecraftDirectory: mcDir,
      assets: '5',
      assetIndex: {
        id: '5',
        url: 'https://example.com/indexes/5.json',
        sha1: indexHash,
        size: indexJson.length,
        totalSize: cachedBuf.length + missingBufA.length + missingBufB.length
      }
    } as unknown as ResolvedVersion

    let inFlight = 0
    let maxInFlight = 0
    let attemptsA = 0
    const fetchedUrls: string[] = []

    const fakeFetch = (async (url: string) => {
      fetchedUrls.push(url)
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      try {
        await new Promise((r) => setTimeout(r, 15))
        if (url === 'https://example.com/indexes/5.json') {
          return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(indexJson) }
        }
        if (url.endsWith(missingHashA)) {
          attemptsA += 1
          if (attemptsA === 1) {
            return { ok: false, status: 503, arrayBuffer: async () => Buffer.alloc(0) }
          }
          return { ok: true, status: 200, arrayBuffer: async () => missingBufA }
        }
        if (url.endsWith(missingHashB)) {
          return { ok: true, status: 200, arrayBuffer: async () => missingBufB }
        }
        return { ok: false, status: 404, arrayBuffer: async () => Buffer.alloc(0) }
      } finally {
        inFlight -= 1
      }
    }) as unknown as typeof fetch

    const res = await ensureMinecraftAssets(resolved, {
      concurrency: 1,
      maxAttempts: 3,
      fetchImpl: fakeFetch,
      sleep: async () => undefined
    })

    expect(res).toEqual({ total: 3, downloaded: 2, skipped: 1 })
    expect(maxInFlight).toBe(1)
    expect(attemptsA).toBe(2)
    expect(fetchedUrls.some((u) => u.endsWith(cachedHash))).toBe(false)
    expect(
      await fs.readFile(path.join(mcDir, 'assets', 'objects', missingHashA.slice(0, 2), missingHashA))
    ).toEqual(missingBufA)
    expect(
      await fs.readFile(path.join(mcDir, 'assets', 'objects', missingHashB.slice(0, 2), missingHashB))
    ).toEqual(missingBufB)
  })
})
