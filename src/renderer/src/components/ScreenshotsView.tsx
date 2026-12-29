import { ExternalLink, FolderOpen, X } from 'lucide-react'
import { useState } from 'react'
import type { ScreenshotInfo } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'

interface ScreenshotsViewProps {
  screenshots: ScreenshotInfo[]
  loading: boolean
  copy: UiCopy
  onOpenFolder: () => void
  onOpenFile: (fileName: string) => void
}

export function ScreenshotsView({
  screenshots,
  loading,
  copy,
  onOpenFolder,
  onOpenFile
}: ScreenshotsViewProps) {
  const [selected, setSelected] = useState<ScreenshotInfo | null>(null)

  return (
    <section className="studio-scroll surface-0 flex-1 overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="hairline-b flex flex-wrap items-end justify-between gap-4 pb-5">
          <div>
            <h1 className="font-display ink-1 text-[32px] leading-tight font-medium tracking-[-0.02em]">
              {copy.shotsTitle}
            </h1>
            <p className="font-mono-num ink-3 mt-1 text-xs">{screenshots.length} captures</p>
          </div>

          <button
            type="button"
            onClick={() => {
              playClickSound()
              onOpenFolder()
            }}
            className="btn-quiet inline-flex h-9 items-center gap-2 rounded-[4px] px-3.5 text-xs font-medium"
          >
            <FolderOpen className="ink-2 h-3.5 w-3.5" strokeWidth={1.5} />
            {copy.openFolder}
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="surface-1 hairline aspect-video" />
            ))}
          </div>
        ) : screenshots.length === 0 ? (
          <div className="hairline surface-1 drafting-grid flex flex-col items-center justify-center gap-3 py-24 text-center">
            <kbd className="hairline-strong surface-2 font-mono-num ink-1 rounded-[4px] px-2.5 py-1 text-xs">
              F2
            </kbd>
            <p className="ink-2 max-w-sm text-xs">{copy.shotsEmpty}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {screenshots.map((shot, idx) => (
              <button
                key={shot.fileName}
                type="button"
                onClick={() => {
                  playClickSound()
                  setSelected(shot)
                }}
                className="hairline surface-1 focus-ring group overflow-hidden text-left transition-colors hover:border-[var(--line-strong)]"
              >
                <div className="relative aspect-video w-full overflow-hidden">
                  <img
                    src={shot.dataUrl}
                    alt={shot.fileName}
                    className="h-full w-full object-cover"
                  />
                  <span className="surface-0 font-mono-num ink-2 absolute top-2 left-2 px-1.5 py-0.5 text-[10px]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="hairline-t px-3 py-2">
                  <p className="font-mono-num ink-2 truncate text-[11px]">{shot.fileName}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-1 hairline-strong flex max-h-full max-w-4xl flex-col overflow-hidden"
          >
            <div className="hairline-b flex items-center justify-between px-4 py-3">
              <span className="font-mono-num ink-1 text-xs">{selected.fileName}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFile(selected.fileName)}
                  className="btn-quiet inline-flex h-8 items-center gap-1.5 rounded-[4px] px-3 text-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Open
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setSelected(null)}
                  className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[4px]"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
            <img
              src={selected.dataUrl}
              alt={selected.fileName}
              className="max-h-[72vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </section>
  )
}
