import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  isNativeForCurrentArch,
  parseJvmArgs,
  resolveGuiJavaExec
} from '../src/main/direct-launcher'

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

  it('prefers sibling javaw.exe on win32 and falls back cleanly otherwise', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-javaw-test-'))
    try {
      const javaExe = path.join(tmp, 'java.exe')
      const javawExe = path.join(tmp, 'javaw.exe')
      await fs.writeFile(javaExe, '')

      // Without javaw.exe -> falls back to java.exe
      expect(await resolveGuiJavaExec(javaExe, 'win32')).toBe(javaExe)

      // With javaw.exe -> selects javaw.exe on win32
      await fs.writeFile(javawExe, '')
      expect(await resolveGuiJavaExec(javaExe, 'win32')).toBe(javawExe)

      // Non-win32 -> leaves path untouched
      expect(await resolveGuiJavaExec(javaExe, 'darwin')).toBe(javaExe)
    } finally {
      await fs.rm(tmp, { recursive: true, force: true })
    }
  })
})
