import { Check, Copy, Send, X } from 'lucide-react'
import { useState } from 'react'
import type { CrashReportBundle } from '@shared/types'

interface CrashReportModalProps {
  open: boolean
  bundle: CrashReportBundle | null
  webhookConfigured: boolean
  sending: boolean
  sendMessage: string
  sendOk: boolean | null
  onSend: () => void
  onClose: () => void
}

export function CrashReportModal({
  open,
  bundle,
  webhookConfigured,
  sending,
  sendMessage,
  sendOk,
  onSend,
  onClose
}: CrashReportModalProps) {
  const [copied, setCopied] = useState(false)

  if (!open) return null

  const handleCopy = async () => {
    if (!bundle) return
    try {
      await navigator.clipboard.writeText(bundle.fullAttachmentText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="surface-1 hairline-strong flex max-h-[82vh] w-full max-w-2xl flex-col rounded-[8px]">
        <div className="hairline-b flex items-center justify-between px-6 py-4">
          <div>
            <h3 className="font-display ink-1 text-base font-medium">
              รายงานปัญหาเกม (Crash Report)
            </h3>
            <p className="ink-3 mt-0.5 text-xs">
              รวบรวมข้อมูลเครื่อง, RAM และ Log ล่าสุดสำหรับส่งให้ทีมงาน 4Edstudio
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring ink-3 rounded-[4px] p-1 hover:text-[var(--ink-1)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="studio-scroll flex-1 overflow-y-auto px-6 py-4">
          {bundle ? (
            <pre className="surface-0 hairline font-mono-num ink-2 whitespace-pre-wrap break-words rounded-[4px] p-4 text-[11px] leading-relaxed">
              {bundle.summaryText}
              {'\n\n'}
              {bundle.fullAttachmentText.slice(bundle.summaryText.length).trim().slice(0, 2600)}
            </pre>
          ) : (
            <div className="ink-3 py-10 text-center text-xs">กำลังรวบรวม Log...</div>
          )}

          {sendMessage && (
            <p className={`mt-3 text-xs font-medium ${sendOk ? 'ink-ok' : 'ink-err'}`}>
              {sendMessage}
            </p>
          )}
        </div>

        <div className="hairline-t flex items-center justify-between px-6 py-4">
          <button
            type="button"
            disabled={!bundle}
            onClick={() => void handleCopy()}
            className="btn-quiet inline-flex h-9 items-center gap-2 rounded-[4px] px-3.5 text-xs font-medium disabled:opacity-40"
          >
            {copied ? (
              <Check className="ink-accent h-3.5 w-3.5" strokeWidth={1.5} />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
            {copied ? 'คัดลอกแล้ว' : 'คัดลอก Log'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-quiet h-9 rounded-[4px] px-3.5 text-xs font-medium"
            >
              ปิด
            </button>
            <button
              type="button"
              disabled={!bundle || !webhookConfigured || sending}
              title={webhookConfigured ? '' : 'ยังไม่ได้ตั้งค่า Webhook URL ใน config.json'}
              onClick={onSend}
              className="btn-primary inline-flex h-9 items-center gap-2 rounded-[4px] px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
              {sending ? 'กำลังส่ง...' : 'ส่งให้ทีมงาน (Discord)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
