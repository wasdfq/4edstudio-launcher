import { CheckCircle2, FileWarning, Loader2, Play, Wrench } from 'lucide-react'
import type { SyncProgressEvent } from '@shared/types'

interface ActionBarProps {
  busy: boolean
  lockedByMaintenance: boolean
  progress: SyncProgressEvent | null
  lastLaunchHint: string
  lastError: string
  packVersion: string
  onSyncAndPlay: () => void
  onOpenRepair: () => void
  onOpenCrashReport: () => void
}

export function ActionBar({
  busy,
  lockedByMaintenance,
  progress,
  lastLaunchHint,
  lastError,
  packVersion,
  onSyncAndPlay,
  onOpenRepair,
  onOpenCrashReport
}: ActionBarProps) {
  return (
    <footer className="flex h-[96px] shrink-0 items-center justify-between gap-6 border-t border-[#272733] bg-[#0B0B0F] px-7">
      {/* Left live feedback area */}
      <div className="min-w-0 flex-1">
        {busy && progress ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="truncate font-medium text-[#F4F4F6]">{progress.message}</span>
              <span className="shrink-0 font-display text-[#F29BD9]">{progress.percent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C1C26]">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${Math.max(4, Math.min(100, progress.percent))}%`,
                  backgroundColor: 'var(--accent-soft)'
                }}
              />
            </div>
            {progress.detail && (
              <p className="truncate text-[11px] text-[#7E7E90]">{progress.detail}</p>
            )}
          </div>
        ) : lastError ? (
          <p className="line-clamp-2 text-xs text-[#FF8CB5]">{lastError}</p>
        ) : lastLaunchHint ? (
          <div className="flex items-center gap-2 text-sm font-medium text-[#F29BD9]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{lastLaunchHint}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-[#C8C8D4]">
              พร้อมเชื่อมต่อ Minecraft Launcher ของแท้
            </span>
            <span className="text-xs text-[#7E7E90]">
              {packVersion
                ? `แพ็กล่าสุดในเครื่อง: v${packVersion}`
                : 'กด Sync & Play เพื่อให้ระบบเตรียมมอดและโปรไฟล์ให้อัตโนมัติ'}
            </span>
          </div>
        )}
      </div>

      {/* Right actions */}
      <div className="flex shrink-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenCrashReport}
          disabled={busy}
          title="ส่งรายงานปัญหา (Crash Report)"
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#272733] bg-[#14141C] px-3.5 text-xs font-medium text-[#B8B8C7] transition-colors hover:border-[#3A3A4A] hover:text-[#F4F4F6] disabled:opacity-45"
        >
          <FileWarning className="h-4 w-4" />
          <span>แจ้งบั๊ก</span>
        </button>

        <button
          type="button"
          onClick={onOpenRepair}
          disabled={busy}
          title="ซ่อมแซมไฟล์เกม"
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#272733] bg-[#14141C] px-3.5 text-xs font-medium text-[#B8B8C7] transition-colors hover:border-[#3A3A4A] hover:text-[#F4F4F6] disabled:opacity-45"
        >
          <Wrench className="h-4 w-4" />
          <span>ซ่อมไฟล์</span>
        </button>

        <button
          type="button"
          onClick={onSyncAndPlay}
          disabled={busy || lockedByMaintenance}
          className="font-display inline-flex h-12 min-w-[184px] items-center justify-center gap-2.5 rounded-xl px-6 text-sm font-bold tracking-wide text-[#08080A] transition-transform hover:brightness-105 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent-soft)' }}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>กำลังดำเนินการ</span>
            </>
          ) : lockedByMaintenance ? (
            <span>ปิดปรับปรุง</span>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              <span>SYNC & PLAY</span>
            </>
          )}
        </button>
      </div>
    </footer>
  )
}
