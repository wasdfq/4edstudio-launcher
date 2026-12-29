import { describe, expect, it } from 'vitest'
import { compareSemver, selectMacDmgAsset } from '../src/shared/semver'

describe('updater semver & macOS asset helpers', () => {
  it('compares semantic versions accurately with or without leading v', () => {
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1)
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1)
    expect(compareSemver('1.0.0', 'v1.0.0')).toBe(0)
    expect(compareSemver('1.0.0', '2.0.0')).toBe(-1)
    expect(compareSemver('1.0', '1.0.0')).toBe(0)
  })

  it('selects matching architecture .dmg asset for macOS', () => {
    const assets = [
      { name: 'Project-4Edstudio-1.0.1-x64.dmg', browser_download_url: 'https://example.com/x64.dmg' },
      { name: 'Project-4Edstudio-1.0.1-arm64.dmg', browser_download_url: 'https://example.com/arm64.dmg' },
      { name: 'Project-4Edstudio-Setup-1.0.1.exe', browser_download_url: 'https://example.com/setup.exe' }
    ]

    expect(selectMacDmgAsset(assets, 'arm64')?.browser_download_url).toBe(
      'https://example.com/arm64.dmg'
    )
    expect(selectMacDmgAsset(assets, 'x64')?.browser_download_url).toBe(
      'https://example.com/x64.dmg'
    )
    expect(
      selectMacDmgAsset([{ name: 'universal.dmg', browser_download_url: 'https://example.com/u.dmg' }], 'arm64')
        ?.browser_download_url
    ).toBe('https://example.com/u.dmg')
  })
})
