import { motion } from 'motion/react'
import { ArrowUpRight, Download, Loader2, Sparkles, X } from 'lucide-react'
import type { UpdateStatus } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'

interface UpdateBannerProps {
  status: UpdateStatus
  copy: UiCopy
  onInstall: () => void
  onOpenDownload: (url: string) => void
  onDismiss: () => void
}

export function UpdateBanner({
  status,
  copy,
  onInstall,
  onOpenDownload,
  onDismiss
}: UpdateBannerProps) {
  const isReady = status.downloaded && status.canAutoInstall
  const isDownloading = status.downloading && !isReady
  const isMacDownload = !status.canAutoInstall && Boolean(status.downloadUrl)
  const pct = Math.max(0, Math.min(100, Math.round(status.progressPercent)))

  return (
    <motion.div
      key="update-banner"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 flex shrink-0 items-center justify-between gap-4 border-b border-[#F28DCB]/25 bg-gradient-to-r from-[#F28DCB]/14 via-[#1B1629]/95 to-[#A78BFA]/14 px-6 py-2.5 backdrop-blur-md"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F28DCB]/18 text-[#F28DCB]"
          style={{ boxShadow: '0 0 14px rgba(242,141,203,0.3)' }}
        >
          {isDownloading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#F6F4FA]">
            {isDownloading
              ? `${copy.updateDownloading} v${status.latestVersion} · ${pct}%`
              : isReady
                ? `${copy.updateReady} (v${status.latestVersion})`
                : `${copy.updateAvailableMac} v${status.latestVersion}`}
          </p>

          {isDownloading && (
            <div className="mt-1.5 h-1 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${Math.max(5, pct)}%`,
                  background: 'linear-gradient(90deg, var(--accent), var(--accent-2))'
                }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {isReady && (
          <button
            type="button"
            onClick={() => {
              playClickSound()
              onInstall()
            }}
            className="btn-shine-sweep font-display inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold text-[#0B0A0F]"
            style={{
              background: 'linear-gradient(115deg, var(--accent) 0%, var(--accent-2) 100%)',
              boxShadow: '0 4px 16px -4px var(--glow)'
            }}
          >
            <Download className="h-3.5 w-3.5" />
            {copy.restartUpdate}
          </button>
        )}

        {!isReady && isMacDownload && (
          <button
            type="button"
            onClick={() => {
              playClickSound()
              onOpenDownload(status.downloadUrl)
            }}
            className="btn-shine-sweep font-display inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold text-[#0B0A0F]"
            style={{
              background: 'linear-gradient(115deg, var(--accent) 0%, var(--accent-2) 100%)',
              boxShadow: '0 4px 16px -4px var(--glow)'
            }}
          >
            {copy.downloadDmg}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          aria-label={copy.dismiss}
          onClick={() => {
            playClickSound()
            onDismiss()
          }}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#9892A6] transition-colors hover:bg-white/10 hover:text-[#F6F4FA]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  )
}
