import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { CrashReportBundle, CrashReportSendResult } from '../shared/types'

const MAX_LOG_CHARS = 12000
const MAX_READ_BYTES = 64 * 1024

function clipEmbedField(value: string, fallback = '-'): string {
  const clean = value.trim() || fallback
  return clean.length > 1000 ? `${clean.slice(0, 997)}...` : clean
}

async function readTailUtf8(filePath: string, maxBytes = MAX_READ_BYTES): Promise<string> {
  const handle = await fs.open(filePath, 'r')
  try {
    const stat = await handle.stat()
    if (stat.size <= maxBytes) {
      const buf = Buffer.allocUnsafe(stat.size)
      const { bytesRead } = await handle.read(buf, 0, stat.size, 0)
      return buf.subarray(0, bytesRead).toString('utf8')
    }
    const start = stat.size - maxBytes
    const buf = Buffer.allocUnsafe(maxBytes)
    const { bytesRead } = await handle.read(buf, 0, maxBytes, start)
    return `...[truncated earlier ${start} bytes]...\n${buf.subarray(0, bytesRead).toString('utf8')}`
  } finally {
    await handle.close()
  }
}

function tailText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text
  return `...[truncated ${text.length - maxChars} chars]...\n${text.slice(-maxChars)}`
}

async function findLatestCrashFile(crashDir: string): Promise<{ name: string; content: string } | null> {
  try {
    const entries = await fs.readdir(crashDir, { withFileTypes: true })
    const txtFiles = entries.filter((e) => e.isFile() && e.name.endsWith('.txt'))
    if (txtFiles.length === 0) return null

    const stats = await Promise.all(
      txtFiles.map(async (e) => {
        const full = path.join(crashDir, e.name)
        const s = await fs.stat(full)
        return { name: e.name, full, mtimeMs: s.mtimeMs }
      })
    )
    stats.sort((a, b) => b.mtimeMs - a.mtimeMs)
    const latest = stats[0]
    const content = await readTailUtf8(latest.full)
    return { name: latest.name, content }
  } catch {
    return null
  }
}

export async function collectCrashReport(opts: {
  gameDir: string
  packVersion?: string
  ramGb: number
  runtimeSummary: string
  playerName?: string
}): Promise<CrashReportBundle> {
  const createdAt = new Date().toISOString()
  const osSummary = `${os.platform()} ${os.release()} (${os.arch()}) / ${Math.round(os.totalmem() / 1024 ** 3)} GB RAM`
  const crash = await findLatestCrashFile(path.join(opts.gameDir, 'crash-reports'))

  let latestLog = ''
  try {
    latestLog = await readTailUtf8(path.join(opts.gameDir, 'logs', 'latest.log'))
  } catch {
    latestLog = '(ไม่พบไฟล์ logs/latest.log)'
  }

  const playerName = opts.playerName?.trim() || 'Unknown'
  const packVersion = opts.packVersion?.trim() || 'unknown'

  const headerLines = [
    `Project 4Edstudio Crash Report`,
    `Time: ${createdAt}`,
    `Player: ${playerName}`,
    `Pack Version: ${packVersion}`,
    `Runtime: ${opts.runtimeSummary}`,
    `Allocated RAM: ${opts.ramGb} GB`,
    `System: ${osSummary}`,
    `Crash File: ${crash ? crash.name : 'none'}`
  ]

  const summaryText = headerLines.join('\n')
  const sections = [summaryText]
  if (crash) {
    sections.push('', '=== LATEST CRASH REPORT ===', tailText(crash.content, MAX_LOG_CHARS))
  }
  sections.push('', '=== LATEST.LOG ===', tailText(latestLog, MAX_LOG_CHARS))

  return {
    createdAt,
    packVersion,
    runtimeSummary: opts.runtimeSummary,
    playerName,
    ramGb: opts.ramGb,
    osSummary,
    crashFileName: crash?.name ?? null,
    summaryText,
    fullAttachmentText: sections.join('\n')
  }
}

export async function sendCrashReportToWebhook(
  webhookUrl: string,
  bundle: CrashReportBundle,
  fetchImpl: typeof fetch = fetch
): Promise<CrashReportSendResult> {
  const cleanUrl = webhookUrl.trim()
  if (!cleanUrl) {
    return { ok: false, error: 'ทีมงานยังไม่ได้ตั้งค่า Discord Webhook URL ใน config.json' }
  }

  try {
    const parsed = new URL(cleanUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Webhook URL ไม่ถูกต้อง' }
    }
  } catch {
    return { ok: false, error: 'Webhook URL ไม่ถูกต้อง' }
  }

  const payload = {
    username: '4Edstudio Crash Reporter',
    embeds: [
      {
        title: 'Project 4Edstudio — รายงานปัญหาเกม',
        color: 0xe34da8,
        fields: [
          { name: 'ผู้เล่น', value: clipEmbedField(bundle.playerName, 'Unknown'), inline: true },
          { name: 'แพ็กเวอร์ชัน', value: clipEmbedField(bundle.packVersion, 'unknown'), inline: true },
          { name: 'RAM', value: clipEmbedField(`${bundle.ramGb} GB`), inline: true },
          { name: 'Runtime', value: clipEmbedField(bundle.runtimeSummary), inline: false },
          { name: 'ระบบ', value: clipEmbedField(bundle.osSummary), inline: false },
          {
            name: 'ไฟล์ Crash ล่าสุด',
            value: clipEmbedField(bundle.crashFileName ?? 'ไม่มี (ส่ง latest.log)'),
            inline: false
          }
        ],
        timestamp: bundle.createdAt
      }
    ]
  }

  const form = new FormData()
  form.append('payload_json', JSON.stringify(payload))
  const safeName = `4edstudio-crash-${bundle.createdAt.replace(/[:.]/g, '-')}.txt`
  form.append('files[0]', new Blob([bundle.fullAttachmentText], { type: 'text/plain' }), safeName)

  try {
    const res = await fetchImpl(cleanUrl, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20_000)
    })
    if (!res.ok) {
      return { ok: false, status: res.status, error: `ส่งรายงานไม่สำเร็จ (HTTP ${res.status})` }
    }
    return { ok: true, status: res.status }
  } catch (err) {
    return { ok: false, error: `เชื่อมต่อ Webhook ไม่ได้: ${(err as Error).message}` }
  }
}
