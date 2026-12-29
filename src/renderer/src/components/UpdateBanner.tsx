import { motion } from 'motion/react'
import { ArrowUpRight, Download, X } from 'lucide-react'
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
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="surface-1 hairline-b relative z-20 flex h-10 shrink-0 items-center justify-between gap-4 px-6"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="bg-accent h-1.5 w-1.5 shrink-0" />
        <p className="font-mono-num ink-1 truncate text-xs">
          {isDownloading
            ? `${copy.updateDownloading} v${status.latestVersion} — ${pct}%`
            : isReady
              ? `${copy.updateReady} v${status.latestVersion}`
              : `${copy.updateAvailableMac} v${status.latestVersion}`}
        </p>

        {isDownloading && (
          <div className="surface-2 h-1 w-32 overflow-hidden">
            <div
              className="bg-accent h-full transition-transform duration-200"
              style={{
                width: '100%',
                transformOrigin: 'left center',
                transform: `scaleX(${Math.max(0.05, pct / 100)})`
              }}
            />
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {isReady && (
          <button
            type="button"
            onClick={() => {
              playClickSound()
              onInstall()
            }}
            className="btn-primary inline-flex h-7 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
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
            className="btn-primary inline-flex h-7 items-center gap-1 rounded-[4px] px-3 text-xs font-medium"
          >
            {copy.downloadDmg}
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        )}

        <button
          type="button"
          aria-label={copy.dismiss}
          onClick={() => {
            playClickSound()
            onDismiss()
          }}
          className="focus-ring ink-3 flex h-7 w-7 items-center justify-center rounded-[4px] transition-colors hover:bg-[var(--bg-2)] hover:text-[var(--ink-1)]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </motion.div>
  )
}
