import fs from 'node:fs/promises'
import path from 'node:path'
import { validatePackManifest, validateRemoteConfig } from '../shared/schemas'
import type { PackManifest, RemoteConfig } from '../shared/types'

export const FALLBACK_REMOTE_CONFIG: RemoteConfig = {
  projectName: 'Project 4Edstudio',
  server: {
    name: 'Project 4Edstudio RP',
    host: 'play.4edstudio.example',
    port: 25565,
    pinToServerList: true
  },
  maintenance: {
    enabled: false,
    message: '',
    allowedNames: []
  },
  runtime: {
    minecraftVersion: '1.20.1',
    modLoader: 'fabric',
    loaderVersion: '0.16.9',
    javaVersion: 17
  },
  manifestUrl: '',
  theme: {
    accentColor: '#F28DCB',
    heroImageUrl: '',
    heroVideoUrl: ''
  },
  links: {
    discord: '',
    rules: '',
    website: ''
  },
  discordRpc: {
    enabled: false,
    clientId: '',
    details: 'Project 4Edstudio',
    state: 'Roleplay Server'
  },
  crashReport: {
    webhookUrl: ''
  },
  news: [
    {
      id: 'setup-notice',
      title: 'ยังไม่ได้เชื่อมต่อ GitHub Config',
      date: '2026-12-29',
      tag: 'Setup',
      summary:
        'กรุณาตั้งค่า VITE_REMOTE_CONFIG_URL ในไฟล์ .env ให้ชี้ไปยังไฟล์ config.json บน GitHub ของเซิร์ฟเวอร์ (ดูวิธีทำใน docs/SETUP.md)',
      url: '',
      imageUrl: '',
      kind: 'news'
    }
  ]
}

export async function loadRemoteConfig(
  remoteConfigUrl: string,
  cacheFile: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ config: RemoteConfig; fromCache: boolean; warning?: string }> {
  const cleanUrl = remoteConfigUrl.trim()

  if (!cleanUrl || cleanUrl.includes('<owner>')) {
    return {
      config: FALLBACK_REMOTE_CONFIG,
      fromCache: true,
      warning: 'ยังไม่ได้ตั้งค่าลิงก์ config.json บน GitHub (กำลังแสดงค่าเริ่มต้น)'
    }
  }

  try {
    const cacheBusted = cleanUrl.includes('?')
      ? `${cleanUrl}&_t=${Date.now()}`
      : `${cleanUrl}?_t=${Date.now()}`
    const res = await fetchImpl(cacheBusted, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(15_000)
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    const raw = (await res.json()) as unknown
    const validated = validateRemoteConfig(raw)

    await fs.mkdir(path.dirname(cacheFile), { recursive: true })
    const tmpCache = `${cacheFile}.${Date.now()}.tmp`
    await fs.writeFile(tmpCache, JSON.stringify(validated, null, 2), 'utf8')
    await fs.rename(tmpCache, cacheFile)
    return { config: validated, fromCache: false }
  } catch (err) {
    // Graceful fallback to last cached config when offline / GitHub unreachable
    try {
      const cachedRaw = JSON.parse(await fs.readFile(cacheFile, 'utf8')) as unknown
      const cachedConfig = validateRemoteConfig(cachedRaw)
      return {
        config: cachedConfig,
        fromCache: true,
        warning: `ไม่สามารถเชื่อมต่อ config ล่าสุดได้ (${(err as Error).message}) — ใช้ข้อมูลแคชล่าสุดแทน`
      }
    } catch {
      return {
        config: FALLBACK_REMOTE_CONFIG,
        fromCache: true,
        warning: `ไม่สามารถโหลด config.json จาก GitHub ได้ (${(err as Error).message})`
      }
    }
  }
}

export async function loadPackManifest(
  manifestUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<PackManifest> {
  const cleanUrl = manifestUrl.trim()
  if (!cleanUrl || cleanUrl.includes('<owner>')) {
    throw new Error('ยังไม่ได้ตั้งค่า manifestUrl ในไฟล์ config.json บน GitHub')
  }

  const cacheBusted = cleanUrl.includes('?')
    ? `${cleanUrl}&_t=${Date.now()}`
    : `${cleanUrl}?_t=${Date.now()}`
  const res = await fetchImpl(cacheBusted, {
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    signal: AbortSignal.timeout(15_000)
  })
  if (!res.ok) {
    throw new Error(`โหลด manifest.json ไม่สำเร็จ (HTTP ${res.status})`)
  }
  const raw = (await res.json()) as unknown
  return validatePackManifest(raw)
}
