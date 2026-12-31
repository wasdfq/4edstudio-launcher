import type { ResolvedLibrary } from '@xmcl/core'
import { describe, expect, it } from 'vitest'
import { installLibrariesInBatches } from '../src/main/loader-installer'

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
})
