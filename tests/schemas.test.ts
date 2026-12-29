import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  assertSafeRelativePath,
  resolveSafeChildPath,
  validatePackManifest,
  validateRemoteConfig
} from '../src/shared/schemas'
import { buildJavaArgs, calculateRecommendedRamGb } from '../src/shared/ram'

const VALID_SHA = 'a'.repeat(64)

describe('schemas & path traversal guard', () => {
  it('validates RemoteConfig for all supported loaders', () => {
    for (const loader of ['fabric', 'forge', 'neoforge', 'vanilla'] as const) {
      const cfg = validateRemoteConfig({
        projectName: 'Project 4Edstudio',
        server: { name: '4Ed RP', host: 'play.4edstudio.net', port: 25565, pinToServerList: true },
        runtime: {
          minecraftVersion: '1.21.1',
          modLoader: loader,
          loaderVersion: loader === 'vanilla' ? '' : '0.16.9',
          javaVersion: 21
        },
        manifestUrl: 'https://raw.githubusercontent.com/4Edstudio/pack/main/manifest.json'
      })
      expect(cfg.runtime.modLoader).toBe(loader)
      expect(cfg.theme.accentColor).toBe('#F28DCB')
      expect(cfg.theme.heroVideoUrl).toBe('')
    }
  })

  it('rejects unsupported modLoader values', () => {
    expect(() =>
      validateRemoteConfig({
        server: { host: 'play.example.com', port: 25565 },
        runtime: { minecraftVersion: '1.20.1', modLoader: 'quilt', javaVersion: 17 },
        manifestUrl: 'https://example.com/manifest.json'
      })
    ).toThrow(/modLoader/i)
  })

  it('normalizes safe relative paths and rejects traversal/absolute paths', () => {
    expect(assertSafeRelativePath('mods\\example.jar')).toBe('mods/example.jar')
    expect(assertSafeRelativePath('config/voicechat/client.properties')).toBe(
      'config/voicechat/client.properties'
    )

    const badPaths = [
      '../evil.jar',
      'mods/../../launcher_profiles.json',
      '..\\evil.jar',
      'C:\\Windows\\System32\\cmd.exe',
      '/etc/passwd',
      'mods/\0bad.jar',
      ''
    ]
    for (const bad of badPaths) {
      expect(() => assertSafeRelativePath(bad), `Expected rejection for: ${bad}`).toThrow()
    }
  })

  it('resolveSafeChildPath keeps resolved paths strictly inside baseDir', () => {
    const base = path.resolve(process.cwd(), 'tmp-game-test')
    const ok = resolveSafeChildPath(base, 'mods/sample.jar')
    expect(ok.startsWith(base)).toBe(true)
    expect(() => resolveSafeChildPath(base, 'mods/../../secret.json')).toThrow()
  })

  it('validates PackManifest and enforces default preserved paths', () => {
    const manifest = validatePackManifest({
      packVersion: '1.2.0',
      generatedAt: '2026-12-29T12:00:00Z',
      managedDirs: ['mods'],
      preservedPaths: ['custom_notes.txt'],
      files: [
        {
          path: 'mods/test.jar',
          sha256: VALID_SHA,
          size: 1024,
          policy: 'sync',
          url: 'https://github.com/4Edstudio/pack/releases/download/pack-1.2.0/test.jar'
        }
      ]
    })

    expect(manifest.preservedPaths).toContain('options.txt')
    expect(manifest.preservedPaths).toContain('saves')
    expect(manifest.preservedPaths).toContain('custom_notes.txt')
  })

  it('rejects manifest containing traversal path', () => {
    expect(() =>
      validatePackManifest({
        packVersion: '1.0.0',
        files: [
          {
            path: '../launcher_profiles.json',
            sha256: VALID_SHA,
            size: 100,
            policy: 'sync',
            url: 'https://example.com/evil.json'
          }
        ]
      })
    ).toThrow(/traversal/i)
  })

  it('rejects duplicate case-insensitive manifest paths and plaintext http URLs', () => {
    expect(() =>
      validatePackManifest({
        packVersion: '1.0.0',
        files: [
          {
            path: 'mods/Foo.jar',
            sha256: VALID_SHA,
            size: 10,
            policy: 'sync',
            url: 'https://example.com/Foo.jar'
          },
          {
            path: 'mods/foo.jar',
            sha256: VALID_SHA,
            size: 10,
            policy: 'sync',
            url: 'https://example.com/foo.jar'
          }
        ]
      })
    ).toThrow(/duplicate/i)

    expect(() =>
      validateRemoteConfig({
        server: { host: 'play.example.com', port: 25565 },
        runtime: { minecraftVersion: '1.20.1', modLoader: 'fabric', javaVersion: 17 },
        manifestUrl: 'http://insecure.example.com/manifest.json'
      })
    ).toThrow(/https/i)
  })

  it('parses heroVideoUrl and news imageUrl/kind with backwards-compatible defaults', () => {
    const cfg = validateRemoteConfig({
      server: { host: 'play.4edstudio.net', port: 25565 },
      runtime: { minecraftVersion: '1.20.1', modLoader: 'fabric', javaVersion: 17 },
      manifestUrl: 'https://raw.githubusercontent.com/wasdfq/4edstudio-pack/main/manifest.json',
      theme: {
        accentColor: '#F28DCB',
        heroImageUrl: 'https://cdn.example.com/hero.png',
        heroVideoUrl: 'https://cdn.example.com/loop.mp4'
      },
      news: [
        { id: 'n1', title: 'News 1', imageUrl: 'https://cdn.example.com/thumb.png', kind: 'news' },
        { id: 'c1', title: 'Patch 1.2', kind: 'changelog' },
        { id: 'old', title: 'Legacy News' }
      ]
    })

    expect(cfg.theme.heroVideoUrl).toBe('https://cdn.example.com/loop.mp4')
    expect(cfg.news[0]).toMatchObject({ imageUrl: 'https://cdn.example.com/thumb.png', kind: 'news' })
    expect(cfg.news[1]).toMatchObject({ imageUrl: '', kind: 'changelog' })
    expect(cfg.news[2]).toMatchObject({ imageUrl: '', kind: 'news' })
  })
})

describe('ram helper', () => {
  const GIB = 1024 * 1024 * 1024

  it('recommends sensible RAM across system sizes', () => {
    expect(calculateRecommendedRamGb(4 * GIB)).toBe(2)
    expect(calculateRecommendedRamGb(8 * GIB)).toBe(4)
    expect(calculateRecommendedRamGb(16 * GIB)).toBe(6)
    expect(calculateRecommendedRamGb(32 * GIB)).toBe(8)
    expect(calculateRecommendedRamGb(64 * GIB)).toBe(8)
  })

  it('builds valid G1GC java args', () => {
    const args = buildJavaArgs(6)
    expect(args).toContain('-Xmx6G')
    expect(args).toContain('-Xms2G')
    expect(args).toContain('-XX:+UseG1GC')
  })
})
