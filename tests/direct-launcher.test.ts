import { describe, expect, it } from 'vitest'
import { isNativeForCurrentArch, parseJvmArgs } from '../src/main/direct-launcher'

describe('direct-launcher', () => {
  it('filters native libraries strictly for current architecture', () => {
    expect(isNativeForCurrentArch('org.lwjgl:lwjgl:3.3.1:natives-windows', 'x64')).toBe(true)
    expect(isNativeForCurrentArch('org.lwjgl:lwjgl:3.3.1:natives-windows-arm64', 'x64')).toBe(false)
    expect(isNativeForCurrentArch('org.lwjgl:lwjgl:3.3.1:natives-windows-x86', 'x64')).toBe(false)
    expect(isNativeForCurrentArch('org.lwjgl:lwjgl:3.3.1:natives-windows-arm64', 'arm64')).toBe(true)
    expect(isNativeForCurrentArch('org.lwjgl:lwjgl:3.3.1:natives-windows-x86', 'arm64')).toBe(false)
  })

  it('parses JVM args cleanly ignoring extra whitespace', () => {
    expect(parseJvmArgs('  -Xmx6G   -Xms2G\n-XX:+UseG1GC  ')).toEqual([
      '-Xmx6G',
      '-Xms2G',
      '-XX:+UseG1GC'
    ])
  })
})
