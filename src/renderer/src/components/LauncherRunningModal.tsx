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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#3A3A4A] bg-[#101015] p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E34DA8]/15 text-[#F29BD9]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#F4F4F6]">
              Minecraft Launcher กำลังเปิดอยู่
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-[#7F7F90] hover:text-[#F4F4F6]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#B8B8C7]">{message}</p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={closing}
            className="h-10 rounded-lg border border-[#272733] px-4 text-xs font-medium text-[#C8C8D4] hover:border-[#3A3A4A]"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={onCloseLauncherAndRetry}
            disabled={closing}
            className="h-10 rounded-lg bg-[#F29BD9] px-4 text-xs font-bold text-[#08080A] hover:brightness-105 disabled:opacity-50"
          >
            {closing ? 'กำลังปิด...' : 'ปิดให้และทำต่อ'}
          </button>
        </div>
      </div>
    </div>
  )
}
