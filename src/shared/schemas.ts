import path from 'node:path'
import type {
  FileSyncPolicy,
  ManifestFileEntry,
  ModLoaderType,
  NewsItem,
  NewsKind,
  PackManifest,
  RemoteConfig
} from './types'

const VALID_LOADERS = new Set<ModLoaderType>(['fabric', 'forge', 'neoforge', 'vanilla'])
const VALID_POLICIES = new Set<FileSyncPolicy>(['sync', 'seed-once'])
const SHA256_REGEX = /^[a-f0-9]{64}$/i
const HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/i

export const DEFAULT_PRESERVED_PATHS = [
  'options.txt',
  'resourcepacks',
  'shaderpacks',
  'screenshots',
  'saves'
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string').map((s) => s.trim())
}

function isSafeHttpUrl(url: string, allowInsecureHttp = false): boolean {
  if (!url) return true
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return true
    if (parsed.protocol === 'http:') {
      if (allowInsecureHttp) return true
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    }
    return false
  } catch {
    return false
  }
}

export function assertSafeRelativePath(relPath: string): string {
  if (typeof relPath !== 'string') {
    throw new Error('Invalid relative path: must be a string')
  }
  if (relPath.includes('\0')) {
    throw new Error(`Unsafe path rejected (null byte): ${relPath}`)
  }

  const trimmed = relPath.trim()
  if (!trimmed) {
    throw new Error('Invalid relative path: empty')
  }

  // Reject Windows drive letters (e.g. C:\foo or C:foo) and UNC/root prefixes
  if (/^[a-zA-Z]:/.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    throw new Error(`Unsafe absolute path rejected: ${relPath}`)
  }

  const normalized = trimmed.replace(/\\/g, '/').replace(/\/+/g, '/')
  const segments = normalized.split('/')

  for (const seg of segments) {
    if (seg === '' || seg === '.' || seg === '..') {
      throw new Error(`Unsafe path traversal rejected: ${relPath}`)
    }
  }

  return segments.join('/')
}

export function resolveSafeChildPath(baseDir: string, relPath: string): string {
  const safeRel = assertSafeRelativePath(relPath)
  const resolvedBase = path.resolve(baseDir)
  const resolvedTarget = path.resolve(resolvedBase, ...safeRel.split('/'))
  const baseWithSep = resolvedBase.endsWith(path.sep) ? resolvedBase : `${resolvedBase}${path.sep}`

  const normalizedBase = process.platform === 'win32' ? baseWithSep.toLowerCase() : baseWithSep
  const normalizedTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget

  if (!normalizedTarget.startsWith(normalizedBase)) {
    throw new Error(`Path escapes base directory: ${relPath}`)
  }

  return resolvedTarget
}

export function validateRemoteConfig(raw: unknown): RemoteConfig {
  if (!isRecord(raw)) {
    throw new Error('Remote config must be a JSON object')
  }

  const serverRaw = isRecord(raw.server) ? raw.server : null
  if (!serverRaw || !asString(serverRaw.host)) {
    throw new Error('Remote config missing required server.host')
  }

  const rawPort = typeof serverRaw.port === 'number' ? serverRaw.port : 25565
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    throw new Error(`Invalid server.port: ${String(serverRaw.port)}`)
  }

  const runtimeRaw = isRecord(raw.runtime) ? raw.runtime : null
  if (!runtimeRaw || !asString(runtimeRaw.minecraftVersion)) {
    throw new Error('Remote config missing required runtime.minecraftVersion')
  }

  const loader = asString(runtimeRaw.modLoader).toLowerCase() as ModLoaderType
  if (!VALID_LOADERS.has(loader)) {
    throw new Error(
      `Invalid runtime.modLoader: "${String(runtimeRaw.modLoader)}". Expected fabric, forge, neoforge, or vanilla`
    )
  }

  const javaVersion =
    typeof runtimeRaw.javaVersion === 'number' && Number.isInteger(runtimeRaw.javaVersion)
      ? runtimeRaw.javaVersion
      : 17
  if (javaVersion < 8 || javaVersion > 25) {
    throw new Error(`Invalid runtime.javaVersion: ${String(runtimeRaw.javaVersion)}`)
  }

  const manifestUrl = asString(raw.manifestUrl)
  if (!manifestUrl || !isSafeHttpUrl(manifestUrl)) {
    throw new Error('Remote config missing valid https manifestUrl')
  }

  const maintenanceRaw = isRecord(raw.maintenance) ? raw.maintenance : {}
  const themeRaw = isRecord(raw.theme) ? raw.theme : {}
  const linksRaw = isRecord(raw.links) ? raw.links : {}
  const rpcRaw = isRecord(raw.discordRpc) ? raw.discordRpc : {}
  const crashRaw = isRecord(raw.crashReport) ? raw.crashReport : {}

  const accentCandidate = asString(themeRaw.accentColor, '#F28DCB')
  const accentColor = HEX_COLOR_REGEX.test(accentCandidate) ? accentCandidate : '#F28DCB'
  const heroImageUrl = asString(themeRaw.heroImageUrl)
  const heroVideoUrl = asString(themeRaw.heroVideoUrl)
  const webhookUrl = asString(crashRaw.webhookUrl)

  const news: NewsItem[] = Array.isArray(raw.news)
    ? raw.news
        .filter(isRecord)
        .map((item, idx) => {
          const rawKind = asString(item.kind, 'news').toLowerCase()
          const kind: NewsKind = rawKind === 'changelog' ? 'changelog' : 'news'
          const img = asString(item.imageUrl)
          return {
            id: asString(item.id, `news-${idx}`),
            title: asString(item.title),
            date: asString(item.date),
            tag: asString(item.tag, kind === 'changelog' ? 'Patch' : 'Update'),
            summary: asString(item.summary),
            url: isSafeHttpUrl(asString(item.url)) ? asString(item.url) : '',
            imageUrl: isSafeHttpUrl(img) ? img : '',
            kind
          }
        })
        .filter((item) => item.title.length > 0)
    : []

  return {
    projectName: asString(raw.projectName, 'Project 4Edstudio'),
    server: {
      name: asString(serverRaw.name, 'Project 4Edstudio RP'),
      host: asString(serverRaw.host),
      port: rawPort,
      pinToServerList: asBoolean(serverRaw.pinToServerList, true)
    },
    maintenance: {
      enabled: asBoolean(maintenanceRaw.enabled, false),
      message: asString(maintenanceRaw.message),
      allowedNames: asStringArray(maintenanceRaw.allowedNames)
    },
    runtime: {
      minecraftVersion: asString(runtimeRaw.minecraftVersion),
      modLoader: loader,
      loaderVersion: asString(runtimeRaw.loaderVersion),
      javaVersion
    },
    manifestUrl,
    theme: {
      accentColor,
      heroImageUrl: isSafeHttpUrl(heroImageUrl) ? heroImageUrl : '',
      heroVideoUrl: isSafeHttpUrl(heroVideoUrl) ? heroVideoUrl : ''
    },
    links: {
      discord: isSafeHttpUrl(asString(linksRaw.discord)) ? asString(linksRaw.discord) : '',
      rules: isSafeHttpUrl(asString(linksRaw.rules)) ? asString(linksRaw.rules) : '',
      website: isSafeHttpUrl(asString(linksRaw.website)) ? asString(linksRaw.website) : ''
    },
    discordRpc: {
      enabled: asBoolean(rpcRaw.enabled, false),
      clientId: asString(rpcRaw.clientId),
      details: asString(rpcRaw.details, 'Project 4Edstudio'),
      state: asString(rpcRaw.state, 'Roleplay Server')
    },
    crashReport: {
      webhookUrl: isSafeHttpUrl(webhookUrl) ? webhookUrl : ''
    },
    news
  }
}

export function validatePackManifest(raw: unknown): PackManifest {
  if (!isRecord(raw)) {
    throw new Error('Pack manifest must be a JSON object')
  }

  const packVersion = asString(raw.packVersion)
  if (!packVersion) {
    throw new Error('Pack manifest missing required packVersion')
  }

  if (!Array.isArray(raw.files)) {
    throw new Error('Pack manifest missing files array')
  }

  const managedDirs = Array.isArray(raw.managedDirs)
    ? asStringArray(raw.managedDirs).map(assertSafeRelativePath)
    : ['mods']

  const preservedSet = new Set<string>(DEFAULT_PRESERVED_PATHS)
  if (Array.isArray(raw.preservedPaths)) {
    for (const p of asStringArray(raw.preservedPaths)) {
      preservedSet.add(assertSafeRelativePath(p))
    }
  }

  const seenPaths = new Set<string>()
  const files: ManifestFileEntry[] = raw.files.map((item, idx) => {
    if (!isRecord(item)) {
      throw new Error(`Manifest file entry at index ${idx} must be an object`)
    }
    const safePath = assertSafeRelativePath(asString(item.path))
    const lowerKey = safePath.toLowerCase()
    if (seenPaths.has(lowerKey)) {
      throw new Error(`Manifest contains duplicate file path: "${safePath}"`)
    }
    seenPaths.add(lowerKey)
    const sha256 = asString(item.sha256).toLowerCase()
    if (!SHA256_REGEX.test(sha256)) {
      throw new Error(`Manifest file "${safePath}" has invalid sha256`)
    }
    const size = typeof item.size === 'number' && Number.isFinite(item.size) && item.size >= 0 ? item.size : 0
    const rawPolicy = asString(item.policy, 'sync') as FileSyncPolicy
    if (!VALID_POLICIES.has(rawPolicy)) {
      throw new Error(`Manifest file "${safePath}" has invalid policy "${rawPolicy}"`)
    }
    const url = asString(item.url)
    if (!url || !isSafeHttpUrl(url)) {
      throw new Error(`Manifest file "${safePath}" has invalid url`)
    }

    return {
      path: safePath,
      sha256,
      size,
      policy: rawPolicy,
      url
    }
  })

  return {
    packVersion,
    generatedAt: asString(raw.generatedAt, new Date().toISOString()),
    managedDirs,
    preservedPaths: Array.from(preservedSet),
    files
  }
}
