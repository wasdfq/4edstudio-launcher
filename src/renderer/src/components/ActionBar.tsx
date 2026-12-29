import { CheckCircle2, FileWarning, Loader2, Play, Wrench } from 'lucide-react'
import type { SyncProgressEvent } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'

interface ActionBarProps {
  busy: boolean
  lockedByMaintenance: boolean
  progress: SyncProgressEvent | null
  lastLaunchHint: string
  lastError: string
  packVersion: string
  copy: UiCopy
  onSyncAndPlay: () => void
  onOpenRepair: () => void
  onOpenCrashReport: () => void
}

function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return ''
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
  }
  return `${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`
}

export function ActionBar({
  busy,
  lockedByMaintenance,
  progress,
  lastLaunchHint,
  lastError,
  packVersion,
  copy,
  onSyncAndPlay,
  onOpenRepair,
  onOpenCrashReport
}: ActionBarProps) {
  const pct = progress ? Math.max(4, Math.min(100, progress.percent)) : 0
  const speedText = formatSpeed(progress?.speedBytesPerSec)
  const progressLabel = progress
    ? [progress.message, speedText].filter(Boolean).join(' · ')
    : ''

  return (
    <footer className="relative z-20 flex h-[90px] shrink-0 items-center justify-between gap-6 border-t border-[rgba(255,255,255,0.06)] bg-[#0E0C14]/90 px-7 backdrop-blur-xl">
      <div className="min-w-0 flex-1">
        {lastError ? (
          <p className="line-clamp-2 text-xs font-medium text-[#FF9BC0]">{lastError}</p>
        ) : lastLaunchHint ? (
          <div className="flex items-center gap-2 text-sm font-medium text-[#F28DCB]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{lastLaunchHint}</span>
          </div>
        ) : busy && progress?.detail ? (
          <span className="block truncate font-numeric text-xs text-[#A8A1B8]">
            {progress.detail}
          </span>
        ) : (
          <span className="text-xs font-medium text-[#9892A6]">
            {packVersion ? `${copy.readyVersion} · v${packVersion}` : copy.ready}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <button
          type="button"
          onMouseEnter={playHoverSound}
          onClick={() => {
            playClickSound()
            onOpenCrashReport()
          }}
          disabled={busy}
          className="studio-glass inline-flex h-11 items-center gap-2 rounded-xl px-3.5 text-xs font-medium text-[#C8C0D6] transition-all hover:text-[#F6F4FA] disabled:opacity-40"
        >
          <FileWarning className="h-4 w-4" />
          <span>{copy.reportBug}</span>
        </button>

        <button
          type="button"
          onMouseEnter={playHoverSound}
          onClick={() => {
            playClickSound()
            onOpenRepair()
          }}
          disabled={busy}
          className="studio-glass inline-flex h-11 items-center gap-2 rounded-xl px-3.5 text-xs font-medium text-[#C8C0D6] transition-all hover:text-[#F6F4FA] disabled:opacity-40"
        >
          <Wrench className="h-4 w-4" />
          <span>{copy.repair}</span>
        </button>

        {/* Dominant Pink→Violet Gradient SYNC & PLAY Button (morphs into live progress bar) */}
        <button
          type="button"
          onMouseEnter={playHoverSound}
          onClick={() => {
            if (!busy && !lockedByMaintenance) onSyncAndPlay()
          }}
          disabled={busy || lockedByMaintenance}
          className={`btn-shine-sweep font-display relative inline-flex h-[54px] items-center justify-center overflow-hidden rounded-2xl px-7 text-[15px] font-bold tracking-wide transition-all duration-200 active:scale-[0.985] disabled:cursor-not-allowed ${
            busy ? 'min-w-[290px] border border-[#F28DCB]/40 bg-[#1B1826] text-[#F6F4FA]' : 'min-w-[216px] text-[#0B0A0F]'
          } ${lockedByMaintenance && !busy ? 'opacity-50' : ''}`}
          style={
            busy
              ? { boxShadow: '0 0 28px -10px rgba(242,141,203,0.45)' }
              : {
                  background: 'linear-gradient(115deg, var(--accent) 0%, var(--accent-2) 100%)',
                  boxShadow: '0 10px 30px -8px var(--glow), 0 0 0 1px rgba(255,255,255,0.18) inset'
                }
          }
        >
          {busy ? (
            <>
              <span
                className="absolute inset-y-0 left-0 transition-[width] duration-200"
                style={{
                  width: `${pct}%`,
                  background:
                    'linear-gradient(90deg, rgba(242,141,203,0.38) 0%, rgba(167,139,250,0.42) 100%)'
                }}
              />
              <span className="relative z-10 flex items-center gap-2 text-xs font-semibold">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#F28DCB]" />
                <span className="truncate">{progressLabel || '...'}</span>
                <span className="font-numeric text-[#F28DCB]">{Math.round(pct)}%</span>
              </span>
            </>
          ) : lockedByMaintenance ? (
            <span>{copy.maintenanceLocked}</span>
          ) : (
            <span className="relative z-10 flex items-center gap-2.5">
              <Play className="h-4 w-4 fill-current" />
              <span>{copy.syncAndPlay}</span>
            </span>
          )}
        </button>
      </div>
    </footer>
  )
}
