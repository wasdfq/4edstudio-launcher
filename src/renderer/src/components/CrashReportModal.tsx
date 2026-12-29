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
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-2xl border border-[#3A3A4A] bg-[#101015]">
        <div className="flex items-center justify-between border-b border-[#272733] px-6 py-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#F4F4F6]">
              รายงานปัญหาเกม (Crash Report)
            </h3>
            <p className="mt-0.5 text-xs text-[#8E8E9E]">
              รวบรวมข้อมูลเครื่อง, RAM และ Log ล่าสุดไว้ให้พร้อมส่งให้ทีมงาน 4Edstudio
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#7F7F90] hover:text-[#F4F4F6]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="studio-scroll flex-1 overflow-y-auto px-6 py-4">
          {bundle ? (
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-[#272733] bg-[#08080A] p-4 font-mono text-[11px] leading-relaxed text-[#C8C8D4]">
              {bundle.summaryText}
              {'\n\n'}
              {bundle.fullAttachmentText.slice(bundle.summaryText.length).trim().slice(0, 2600)}
            </pre>
          ) : (
            <div className="py-10 text-center text-sm text-[#8E8E9E]">กำลังรวบรวม Log...</div>
          )}

          {sendMessage && (
            <p
              className={`mt-3 text-xs font-medium ${
                sendOk ? 'text-emerald-400' : 'text-[#FF8CB5]'
              }`}
            >
              {sendMessage}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#272733] px-6 py-4">
          <button
            type="button"
            disabled={!bundle}
            onClick={() => void handleCopy()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#272733] bg-[#17171F] px-4 text-xs font-medium text-[#F4F4F6] hover:border-[#3A3A4A] disabled:opacity-45"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#F29BD9]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'คัดลอกแล้ว' : 'คัดลอก Log'}
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-[#272733] px-4 text-xs font-medium text-[#C8C8D4]"
            >
              ปิด
            </button>
            <button
              type="button"
              disabled={!bundle || !webhookConfigured || sending}
              title={webhookConfigured ? '' : 'ทีมงานยังไม่ได้ตั้งค่า Webhook URL ใน config.json'}
              onClick={onSend}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#F29BD9] px-4 text-xs font-bold text-[#08080A] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'กำลังส่ง...' : 'ส่งให้ทีมงาน (Discord)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
