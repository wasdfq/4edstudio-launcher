import {
  ArrowUpRight,
  Check,
  Copy,
  FileWarning,
  Loader2,
  Play,
  RefreshCw,
  Wrench
} from 'lucide-react'
import { useState } from 'react'
import type { NewsItem, RemoteConfig, ServerStatus, SyncProgressEvent } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'
import { KineticLogoStage } from './KineticLogoStage'

interface HeroStageProps {
  config: RemoteConfig
  configFromCache: boolean
  configWarning?: string
  serverStatus: ServerStatus
  refreshing: boolean
  busy: boolean
  gameRunning: boolean
  lockedByMaintenance: boolean
  progress: SyncProgressEvent | null
  lastLaunchHint: string
  lastError: string
  packVersion: string
  copy: UiCopy
  onRefresh: () => void
  onSyncAndPlay: () => void
  onOpenRepair: () => void
  onOpenCrashReport: () => void
  onOpenExternal: (url: string) => void
}

function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return ''
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
  }
  return `${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`
}

function MiniPlayerHead({ name, id }: { name: string; id: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      title={name}
      className="surface-2 hairline flex h-[22px] w-[22px] items-center justify-center overflow-hidden rounded-[3px] text-[10px] font-medium"
    >
      {!failed ? (
        <img
          src={`https://mc-heads.net/avatar/${encodeURIComponent(id || name)}/44`}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="ink-accent">{name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  )
}

export function HeroStage({
  config,
  configFromCache,
  configWarning,
  serverStatus,
  refreshing,
  busy,
  gameRunning,
  lockedByMaintenance,
  progress,
  lastLaunchHint,
  lastError,
  packVersion,
  copy,
  onRefresh,
  onSyncAndPlay,
  onOpenRepair,
  onOpenCrashReport,
  onOpenExternal
}: HeroStageProps) {
  const [copied, setCopied] = useState(false)
  const [newsFilter, setNewsFilter] = useState<'all' | 'news' | 'changelog'>('all')
  const [expandedId, setExpandedId] = useState<string>(config.news[0]?.id ?? '')
  const [ctaOffset, setCtaOffset] = useState({ x: 0, y: 0 })

  const displayAddress =
    config.server.port === 25565 ? config.server.host : `${config.server.host}:${config.server.port}`

  const filteredNews = config.news.filter((item) =>
    newsFilter === 'all' ? true : item.kind === newsFilter
  )

  const sampleHeads = serverStatus.playersSample.slice(0, 5)
  const overflowCount = Math.max(0, serverStatus.playersOnline - sampleHeads.length)

  const pct = progress ? Math.max(4, Math.min(100, progress.percent)) : 0
  const speedText = formatSpeed(progress?.speedBytesPerSec)
  const progressLabel = progress ? [progress.message, speedText].filter(Boolean).join(' · ') : ''

  const handleCopyIp = async () => {
    try {
      playClickSound()
      await navigator.clipboard.writeText(displayAddress)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore clipboard error
    }
  }

  const handleCtaMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (busy || lockedByMaintenance) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 6
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 4
    setCtaOffset({ x, y })
  }

  const toggleExpand = (item: NewsItem) => {
    playClickSound()
    setExpandedId((prev) => (prev === item.id ? '' : item.id))
  }

  return (
    <div className="surface-0 flex min-h-0 flex-1 overflow-hidden">
      {/* Left Editorial Column */}
      <section className="hairline-r flex w-[56%] min-w-[520px] flex-col justify-between overflow-hidden">
        {/* Top Live Server Telemetry Strip */}
        <div className="hairline-b flex h-12 shrink-0 items-center justify-between gap-4 px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                serverStatus.online ? 'bg-ok' : 'surface-2'
              }`}
            />
            <span className="ink-1 text-xs font-medium">
              {serverStatus.online ? copy.online : copy.offline}
            </span>

            {serverStatus.online && (
              <>
                <span className="ink-3 font-mono-num text-xs">
                  {serverStatus.playersOnline}/{serverStatus.playersMax}
                </span>
                {serverStatus.latencyMs !== null && (
                  <span className="ink-ok font-mono-num text-xs">
                    {serverStatus.latencyMs}ms
                  </span>
                )}
                {sampleHeads.length > 0 && (
                  <div className="flex items-center -space-x-1">
                    {sampleHeads.map((p) => (
                      <MiniPlayerHead key={p.id || p.name} name={p.name} id={p.id} />
                    ))}
                    {overflowCount > 0 && (
                      <span className="font-mono-num ink-3 pl-2 text-[11px]">
                        +{overflowCount}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyIp()}
              className="btn-quiet inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 text-[11px]"
            >
              <span className="font-mono-num">{displayAddress}</span>
              {copied ? (
                <Check className="ink-accent h-3 w-3" strokeWidth={1.5} />
              ) : (
                <Copy className="ink-3 h-3 w-3" strokeWidth={1.5} />
              )}
            </button>

            <button
              type="button"
              aria-label="Refresh server status"
              onClick={() => {
                playClickSound()
                onRefresh()
              }}
              disabled={refreshing}
              className="btn-quiet flex h-7 w-7 items-center justify-center rounded-[4px] disabled:opacity-40"
            >
              <RefreshCw
                className={`ink-2 h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
            </button>
          </div>
        </div>

        {/* Center Monumental Title + Magnetic Primary CTA */}
        <div className="flex flex-col justify-center gap-6 px-8 py-8">
          <div>
            <p className="ink-3 font-mono-num mb-3 text-[11px]">
              {config.server.name}
            </p>
            <h1 className="font-display ink-1 text-[56px] leading-[0.98] font-medium tracking-[-0.03em]">
              {config.projectName}
            </h1>
          </div>

          {config.maintenance.enabled && (
            <div className="hairline-strong surface-1 flex items-center gap-3 rounded-[4px] px-4 py-2.5 text-xs">
              <span className="bg-warn h-1.5 w-1.5 shrink-0" />
              <span className="ink-1 font-medium">{copy.maintenanceLocked}</span>
              <span className="ink-2 truncate">{config.maintenance.message}</span>
            </div>
          )}

          {configFromCache && configWarning && (
            <div className="hairline surface-1 ink-2 rounded-[4px] px-3 py-2 text-xs">
              {configWarning}
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onPointerMove={handleCtaMove}
              onPointerLeave={() => setCtaOffset({ x: 0, y: 0 })}
              onClick={() => {
                if (!busy && !gameRunning && !lockedByMaintenance) onSyncAndPlay()
              }}
              disabled={busy || gameRunning || lockedByMaintenance}
              className={`focus-ring relative inline-flex h-12 items-center justify-center overflow-hidden rounded-[6px] px-6 text-[13px] font-semibold tracking-[0.01em] transition-[background-color,border-color,opacity,transform] duration-150 disabled:cursor-not-allowed ${
                busy
                  ? 'hairline-strong surface-2 ink-1 min-w-[272px]'
                  : gameRunning
                    ? 'hairline-strong surface-1 ink-ok min-w-[196px]'
                    : 'btn-primary min-w-[196px]'
              } ${lockedByMaintenance && !busy && !gameRunning ? 'opacity-45' : ''}`}
              style={
                !busy && !gameRunning && !lockedByMaintenance
                  ? { transform: `translate3d(${ctaOffset.x}px, ${ctaOffset.y}px, 0)` }
                  : undefined
              }
            >
              {busy ? (
                <>
                  <span
                    className="bg-accent absolute inset-y-0 left-0 opacity-25 transition-transform duration-200"
                    style={{
                      width: '100%',
                      transformOrigin: 'left center',
                      transform: `scaleX(${pct / 100})`
                    }}
                  />
                  <span className="relative z-10 flex items-center gap-2 text-xs font-medium">
                    <Loader2 className="ink-accent h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                    <span className="truncate">{progressLabel}</span>
                    <span className="font-mono-num ink-accent">{Math.round(pct)}%</span>
                  </span>
                </>
              ) : gameRunning ? (
                <span className="flex items-center gap-2 text-xs font-medium">
                  <span className="bg-ok h-2 w-2 rounded-full" />
                  <span>{copy.gameRunning}</span>
                </span>
              ) : lockedByMaintenance ? (
                <span>{copy.maintenanceLocked}</span>
              ) : (
                <span className="flex items-center gap-2">
                  <Play className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
                  <span>{copy.syncAndPlay}</span>
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                playClickSound()
                onOpenRepair()
              }}
              className="btn-quiet inline-flex h-12 items-center gap-2 rounded-[6px] px-4 text-xs font-medium disabled:opacity-40"
            >
              <Wrench className="ink-2 h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{copy.repair}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                playClickSound()
                onOpenCrashReport()
              }}
              className="btn-quiet inline-flex h-12 items-center gap-2 rounded-[6px] px-4 text-xs font-medium disabled:opacity-40"
            >
              <FileWarning className="ink-2 h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{copy.reportBug}</span>
            </button>
          </div>

          {/* Concise live state line */}
          <div className="min-h-[20px]">
            {lastError ? (
              <p className="ink-err line-clamp-3 break-words text-xs" title={lastError}>
                {lastError}
              </p>
            ) : lastLaunchHint ? (
              <p className="ink-accent text-xs">{lastLaunchHint}</p>
            ) : busy && progress?.detail ? (
              <p className="ink-3 font-mono-num truncate text-[11px]">{progress.detail}</p>
            ) : (
              <p className="ink-3 font-mono-num text-[11px]">
                {packVersion ? `${copy.readyVersion} · v${packVersion}` : copy.ready}
              </p>
            )}
          </div>
        </div>

        {/* Bottom Editorial News & Patch Notes Index */}
        <div className="hairline-t flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="hairline-b flex h-10 shrink-0 items-center justify-between px-8">
            <span className="ink-2 text-xs font-medium">{copy.changelogTitle}</span>
            <div className="flex items-center gap-4 text-[11px]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'news', label: 'News' },
                  { id: 'changelog', label: 'Patch' }
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    playClickSound()
                    setNewsFilter(f.id)
                  }}
                  className={`focus-ring rounded-[2px] transition-colors ${
                    newsFilter === f.id ? 'ink-accent font-medium' : 'ink-3 hover:text-[var(--ink-1)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="studio-scroll flex-1 overflow-y-auto px-8">
            {filteredNews.length === 0 ? (
              <p className="ink-3 py-8 text-xs">—</p>
            ) : (
              <ul>
                {filteredNews.map((item, idx) => {
                  const isOpen = expandedId === item.id
                  return (
                    <li key={item.id} className="hairline-b">
                      <button
                        type="button"
                        onClick={() => toggleExpand(item)}
                        className="focus-ring flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:text-[var(--ink-1)]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="font-mono-num ink-3 w-5 shrink-0 text-[11px]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`truncate text-[13px] ${
                              isOpen ? 'ink-1 font-medium' : 'ink-2'
                            }`}
                          >
                            {item.title}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="ink-3 text-[11px]">{item.tag}</span>
                          <span className="font-mono-num ink-3 text-[11px]">{item.date}</span>
                        </div>
                      </button>

                      {isOpen && (item.summary || item.url || item.imageUrl) && (
                        <div className="flex gap-4 pb-4 pl-8">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt=""
                              className="hairline h-16 w-28 shrink-0 rounded-[4px] object-cover"
                            />
                          )}
                          <div className="min-w-0 space-y-1.5">
                            {item.summary && (
                              <p className="ink-2 text-xs leading-relaxed">{item.summary}</p>
                            )}
                            {item.url && (
                              <button
                                type="button"
                                onClick={() => onOpenExternal(item.url)}
                                className="focus-ring ink-accent inline-flex items-center gap-1 rounded-[2px] text-xs font-medium hover:opacity-80"
                              >
                                {copy.readMore}
                                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Right Interactive Kinetic Stage */}
      <KineticLogoStage config={config} packVersion={packVersion} />
    </div>
  )
}
