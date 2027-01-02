import {
  ArrowUpRight,
  FileWarning,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Wrench
} from 'lucide-react'
import { useState } from 'react'
import type { NewsItem, RemoteConfig, ServerStatus, SyncProgressEvent } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'
import { KineticLogoStage } from './KineticLogoStage'
import type { Logo3DAttitude } from './Logo3DCanvas'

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
      className="surface-2 hairline flex h-[22px] w-[22px] items-center justify-center overflow-hidden rounded-[3px] text-[11px] font-medium"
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
  const [newsFilter, setNewsFilter] = useState<'all' | 'news' | 'changelog'>('all')
  const [expandedId, setExpandedId] = useState<string>(config.news[0]?.id ?? '')
  const [stagePaused, setStagePaused] = useState(false)
  const [resetSignal, setResetSignal] = useState(0)
  const [attitude, setAttitude] = useState<Logo3DAttitude>({ yawDeg: 10, pitchDeg: -3 })

  const filteredNews = config.news.filter((item) =>
    newsFilter === 'all' ? true : item.kind === newsFilter
  )

  const sampleHeads = serverStatus.playersSample.slice(0, 5)
  const overflowCount = Math.max(0, serverStatus.playersOnline - sampleHeads.length)

  const pct = progress ? Math.max(4, Math.min(100, progress.percent)) : 0
  const speedText = formatSpeed(progress?.speedBytesPerSec)

  const loaderLabel =
    config.runtime.modLoader === 'neoforge'
      ? 'NeoForge'
      : config.runtime.modLoader.charAt(0).toUpperCase() + config.runtime.modLoader.slice(1)

  const show3DControls = !config.theme.heroVideoUrl && !config.theme.heroImageUrl

  const toggleExpand = (item: NewsItem) => {
    playClickSound()
    setExpandedId((prev) => (prev === item.id ? '' : item.id))
  }

  return (
    <div className="surface-0 relative flex min-h-0 flex-1 overflow-hidden">
      {/* Full-bleed interactive 3D background stage */}
      <div className="absolute inset-0 z-0">
        <KineticLogoStage
          config={config}
          packVersion={packVersion}
          paused={stagePaused}
          resetSignal={resetSignal}
          onAttitudeChange={setAttitude}
        />
      </div>

      {/* Volumetric diagonal light slashes + edge readability vignette */}
      <div className="stage-slash-beam z-10" style={{ left: '14%' }} aria-hidden="true" />
      <div
        className="stage-slash-beam z-10"
        style={{ left: '62%', opacity: 0.65 }}
        aria-hidden="true"
      />
      <div className="tactical-vignette absolute inset-0 z-10" aria-hidden="true" />

      {/* Architectural corner registration crosshairs */}
      <span className="reg-mark absolute top-4 left-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute top-4 right-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute bottom-4 left-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute bottom-4 right-4 z-20" aria-hidden="true" />

      {/* Floating Concept A Smoked-Glass HUD Layer */}
      <div className="pointer-events-none relative z-20 flex min-h-0 flex-1 flex-col justify-between p-7">
        {/* Top Floating HUD Row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* Top-Left Server Telemetry Capsule (no IP readout) */}
          <div className="glass-hud chamfer-sm pointer-events-auto flex items-center gap-3 px-4 py-2">
            <div role="status" className="flex min-w-0 items-center gap-2.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  serverStatus.online ? 'bg-ok' : 'surface-2'
                }`}
                aria-hidden="true"
              />
              <span className="ink-1 text-[12px] font-medium">
                {serverStatus.online ? copy.online : copy.offline}
              </span>

              {serverStatus.online && (
                <>
                  <span className="ink-2 font-mono-num text-[12px]">
                    {serverStatus.playersOnline}/{serverStatus.playersMax}
                  </span>
                  {serverStatus.latencyMs !== null && (
                    <span className="ink-ok font-mono-num text-[12px]">
                      {serverStatus.latencyMs}ms
                    </span>
                  )}
                  {sampleHeads.length > 0 && (
                    <div className="flex items-center -space-x-1 pl-1">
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

            <button
              type="button"
              aria-label="Refresh server status"
              onClick={() => {
                playClickSound()
                onRefresh()
              }}
              disabled={refreshing}
              className="btn-quiet flex h-7 w-7 items-center justify-center rounded-[4px]"
            >
              <RefreshCw
                className={`ink-2 h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.6}
              />
            </button>
          </div>

          {/* Top-Right Compact Runtime & 3D Camera Controls (no Pack version) */}
          <div className="glass-hud chamfer-sm pointer-events-auto flex items-center gap-3 px-3.5 py-2">
            <div className="font-mono-num text-right text-[11px] leading-tight">
              <p className="ink-1 font-medium">
                Minecraft {config.runtime.minecraftVersion}
              </p>
              <p className="ink-3">
                {loaderLabel} Java {config.runtime.javaVersion}
              </p>
            </div>

            {show3DControls && (
              <>
                <div className="hairline-l font-mono-num ink-3 pl-3 text-right text-[11px] leading-tight">
                  <p>Yaw {attitude.yawDeg}°</p>
                  <p>Pitch {attitude.pitchDeg}°</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound()
                      setStagePaused((prev) => !prev)
                    }}
                    aria-label={stagePaused ? 'Resume 3D motion' : 'Pause 3D motion'}
                    title={stagePaused ? 'Resume 3D motion' : 'Pause 3D motion'}
                    className="btn-quiet flex h-7 w-7 items-center justify-center rounded-[4px]"
                  >
                    {stagePaused ? (
                      <Play className="ink-1 h-3.5 w-3.5" strokeWidth={1.6} />
                    ) : (
                      <Pause className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound()
                      setResetSignal((n) => n + 1)
                    }}
                    aria-label="Reset 3D view"
                    title="Reset 3D view"
                    className="btn-quiet flex h-7 w-7 items-center justify-center rounded-[4px]"
                  >
                    <RotateCcw className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Bottom Floating HUD Row */}
        <div className="flex flex-wrap items-end justify-between gap-6">
          {/* Bottom-Left Hero Title & Chamfered PLAY Trigger */}
          <div className="pointer-events-auto flex max-w-[480px] min-w-0 flex-col gap-4">
            <div className="min-w-0 space-y-2">
              <h1
                className="font-display ink-1 min-w-0 text-[52px] leading-[1.0] font-semibold tracking-[-0.03em]"
                style={{ overflowWrap: 'break-word', textWrap: 'balance' }}
              >
                {config.projectName}
              </h1>
              <p className="ink-2 text-[14px]">{config.server.name}</p>
            </div>

            {config.maintenance.enabled && (
              <div className="glass-hud flex items-center gap-3 rounded-[5px] px-4 py-2 text-[12px]">
                <span className="bg-warn h-1.5 w-1.5 shrink-0" aria-hidden="true" />
                <span className="ink-1 font-medium">{copy.maintenanceLocked}</span>
                <span className="ink-2 truncate">{config.maintenance.message}</span>
              </div>
            )}

            {configFromCache && configWarning && (
              <div className="glass-hud ink-2 rounded-[5px] px-3.5 py-2 text-[12px]">
                {configWarning}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (!busy && !gameRunning && !lockedByMaintenance) onSyncAndPlay()
                }}
                disabled={busy || gameRunning || lockedByMaintenance}
                className={`focus-ring chamfer relative inline-flex h-12 items-center justify-center overflow-hidden px-7 text-[14px] font-semibold whitespace-nowrap ${
                  busy
                    ? 'glass-hud ink-1 min-w-[264px]'
                    : gameRunning
                      ? 'glass-hud ink-ok min-w-[196px]'
                      : 'btn-play-tactical min-w-[196px]'
                }`}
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
                    <span className="relative z-10 flex items-center gap-2 text-[12px] font-medium">
                      <Loader2 className="ink-accent h-3.5 w-3.5 animate-spin" strokeWidth={1.6} />
                      <span className="truncate">{progress?.message ?? ''}</span>
                      {speedText && <span className="font-mono-num ink-2">{speedText}</span>}
                      <span className="font-mono-num ink-accent">{Math.round(pct)}%</span>
                    </span>
                  </>
                ) : gameRunning ? (
                  <span className="flex items-center gap-2 text-[13px] font-medium">
                    <span className="bg-ok h-2 w-2 rounded-full" aria-hidden="true" />
                    <span>{copy.gameRunning}</span>
                  </span>
                ) : lockedByMaintenance ? (
                  <span>{copy.maintenanceLocked}</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Play className="h-4 w-4 fill-current" strokeWidth={1.6} />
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
                className="glass-hud focus-ring inline-flex h-12 items-center gap-2 rounded-[5px] px-4 text-[12px] font-medium whitespace-nowrap text-[var(--ink-1)] transition-colors hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:bg-[var(--surface-disabled)] disabled:text-[var(--ink-disabled)] disabled:border-[var(--line)]"
              >
                <Wrench className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
                <span>{copy.repair}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  playClickSound()
                  onOpenCrashReport()
                }}
                className="glass-hud focus-ring inline-flex h-12 items-center gap-2 rounded-[5px] px-4 text-[12px] font-medium whitespace-nowrap text-[var(--ink-1)] transition-colors hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:bg-[var(--surface-disabled)] disabled:text-[var(--ink-disabled)] disabled:border-[var(--line)]"
              >
                <FileWarning className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
                <span>{copy.reportBug}</span>
              </button>
            </div>

            {/* Active-only live feedback (hidden cleanly when idle) */}
            {(lastError || lastLaunchHint || (busy && progress?.detail)) && (
              <div className="min-h-[18px]">
                {lastError ? (
                  <p className="ink-err line-clamp-3 break-words text-[12px]" title={lastError}>
                    {lastError}
                  </p>
                ) : lastLaunchHint ? (
                  <p className="ink-accent text-[12px]">{lastLaunchHint}</p>
                ) : (
                  <p className="ink-3 font-mono-num truncate text-[12px]">{progress?.detail}</p>
                )}
              </div>
            )}
          </div>

          {/* Bottom-Right Translucent Updates Rail */}
          <aside className="glass-hud chamfer-sm pointer-events-auto hidden max-h-[280px] w-[316px] shrink-0 flex-col overflow-hidden md:flex">
            <div className="hairline-b flex h-10 shrink-0 items-center justify-between px-4">
              <h2 className="ink-1 text-[13px] font-medium">{copy.changelogTitle}</h2>
              <div className="flex items-center gap-3 text-[12px]">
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
                    className={`focus-ring rounded-[3px] whitespace-nowrap transition-colors ${
                      newsFilter === f.id
                        ? 'ink-accent font-medium'
                        : 'ink-3 hover:text-[var(--ink-1)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="studio-scroll flex-1 overflow-y-auto px-4">
              {filteredNews.length === 0 ? (
                <p className="ink-3 py-6 text-[12px]">No updates yet</p>
              ) : (
                <ul>
                  {filteredNews.map((item, idx) => {
                    const isOpen = expandedId === item.id
                    return (
                      <li key={item.id} className="hairline-b last:border-b-0">
                        <button
                          type="button"
                          onClick={() => toggleExpand(item)}
                          className="focus-ring flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[var(--ink-1)]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="font-mono-num ink-accent w-5 shrink-0 text-[11px]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={`truncate text-[12px] ${
                                isOpen ? 'ink-1 font-medium' : 'ink-2'
                              }`}
                            >
                              {item.title}
                            </span>
                          </div>
                          <span className="ink-3 shrink-0 text-[11px]">{item.tag}</span>
                        </button>

                        {isOpen && (item.summary || item.url || item.imageUrl) && (
                          <div className="space-y-2 pb-3 pl-7">
                            {item.imageUrl && (
                              <img
                                src={item.imageUrl}
                                alt=""
                                className="hairline h-16 w-full rounded-[4px] object-cover"
                              />
                            )}
                            {item.summary && (
                              <p className="ink-2 text-[12px] leading-relaxed">{item.summary}</p>
                            )}
                            {item.url && (
                              <button
                                type="button"
                                onClick={() => onOpenExternal(item.url)}
                                className="focus-ring ink-accent inline-flex items-center gap-1 rounded-[3px] text-[12px] font-medium hover:opacity-80"
                              >
                                {copy.readMore}
                                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
