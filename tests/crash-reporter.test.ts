import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { collectCrashReport, sendCrashReportToWebhook } from '../src/main/crash-reporter'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '4ed-crash-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })))
})

describe('crash-reporter', () => {
  it('collects newest crash report and truncates huge logs cleanly', async () => {
    const gameDir = await makeTempDir()
    await fs.mkdir(path.join(gameDir, 'crash-reports'), { recursive: true })
    await fs.mkdir(path.join(gameDir, 'logs'), { recursive: true })

    await fs.writeFile(path.join(gameDir, 'crash-reports', 'crash-old.txt'), 'OLD_CRASH')
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(path.join(gameDir, 'crash-reports', 'crash-new.txt'), 'NEW_CRASH_DETAIL')
    await fs.writeFile(path.join(gameDir, 'logs', 'latest.log'), 'X'.repeat(20000))

    const bundle = await collectCrashReport({
      gameDir,
      packVersion: '1.2.3',
      ramGb: 6,
      runtimeSummary: 'MC 1.20.1 / fabric 0.16.9',
      playerName: 'NatsuRP'
    })

    expect(bundle.crashFileName).toBe('crash-new.txt')
    expect(bundle.fullAttachmentText).toContain('NEW_CRASH_DETAIL')
    expect(bundle.fullAttachmentText).toContain('truncated')
    expect(bundle.fullAttachmentText).not.toContain('OLD_CRASH')
  })

  it('handles missing logs gracefully', async () => {
    const gameDir = await makeTempDir()
    const bundle = await collectCrashReport({
      gameDir,
      ramGb: 4,
      runtimeSummary: 'MC 1.21.1 / vanilla'
    })
    expect(bundle.crashFileName).toBeNull()
    expect(bundle.fullAttachmentText).toContain('ไม่พบไฟล์ logs/latest.log')
  })

  it('sends Discord multipart/form-data payload with attached txt file', async () => {
    const gameDir = await makeTempDir()
    const bundle = await collectCrashReport({
      gameDir,
      packVersion: '1.0.0',
      ramGb: 6,
      runtimeSummary: 'MC 1.20.1 / fabric'
    })

    let capturedBody: unknown
    const result = await sendCrashReportToWebhook(
      'https://discord.com/api/webhooks/123/abc',
      bundle,
      (async (_url, init) => {
        capturedBody = init?.body
        return new Response(null, { status: 204 })
      }) as typeof fetch
    )

    expect(result.ok).toBe(true)
    expect(capturedBody).toBeInstanceOf(FormData)
    const fd = capturedBody as FormData
    const payload = JSON.parse(String(fd.get('payload_json')))
    expect(payload.embeds[0].color).toBe(0xe34da8)
    expect(fd.get('files[0]')).toBeTruthy()
  })
})
