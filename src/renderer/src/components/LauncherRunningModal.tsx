import { AlertTriangle, X } from 'lucide-react'

interface LauncherRunningModalProps {
  open: boolean
  message: string
  closing: boolean
  onCloseLauncherAndRetry: () => void
  onCancel: () => void
}

export function LauncherRunningModal({
  open,
  message,
  closing,
  onCloseLauncherAndRetry,
  onCancel
}: LauncherRunningModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="surface-1 hairline-strong w-full max-w-md rounded-[8px] p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="ink-warn h-4 w-4 shrink-0" strokeWidth={1.5} />
            <h3 className="font-display ink-1 text-base font-medium">
              Minecraft Launcher กำลังเปิดอยู่
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="focus-ring ink-3 rounded-[4px] p-1 hover:text-[var(--ink-1)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <p className="ink-2 mt-3 text-xs leading-relaxed">{message}</p>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={closing}
            className="btn-quiet h-9 rounded-[4px] px-3.5 text-xs font-medium"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={onCloseLauncherAndRetry}
            disabled={closing}
            className="btn-primary h-9 rounded-[4px] px-3.5 text-xs font-semibold disabled:opacity-50"
          >
            {closing ? 'กำลังปิด...' : 'ปิดให้และทำต่อ'}
          </button>
        </div>
      </div>
    </div>
  )
}
