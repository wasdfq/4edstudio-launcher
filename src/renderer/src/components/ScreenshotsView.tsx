import { Camera, ExternalLink, FolderOpen, X } from 'lucide-react'
import { useState } from 'react'
import type { ScreenshotInfo } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'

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
    <section className="studio-scroll flex-1 overflow-y-auto bg-transparent px-9 py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-[-0.02em] text-[#F6F4FA]">
              {copy.shotsTitle}
            </h1>
            <p className="font-numeric mt-1 text-xs text-[#9892A6]">
              {screenshots.length} PNG
            </p>
          </div>

          <button
            type="button"
            onMouseEnter={playHoverSound}
            onClick={() => {
              playClickSound()
              onOpenFolder()
            }}
            className="studio-glass inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-medium text-[#F6F4FA]"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#F28DCB]" />
            {copy.openFolder}
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer aspect-video rounded-xl" />
            ))}
          </div>
        ) : screenshots.length === 0 ? (
          <div className="studio-glass flex flex-col items-center justify-center rounded-2xl py-20 text-center">
            <Camera className="h-9 w-9 text-[#7D778C]" />
            <p className="mt-3 max-w-sm text-sm text-[#A8A1B8]">{copy.shotsEmpty}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {screenshots.map((shot) => (
              <button
                key={shot.fileName}
                type="button"
                onMouseEnter={playHoverSound}
                onClick={() => {
                  playClickSound()
                  setSelected(shot)
                }}
                className="studio-glass studio-card-hover group relative overflow-hidden rounded-xl text-left"
              >
                <div className="aspect-video w-full overflow-hidden bg-[#1B1826]">
                  <img
                    src={shot.dataUrl}
                    alt={shot.fileName}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="px-3 py-2">
                  <p className="truncate font-numeric text-[11px] font-medium text-[#E5E0EE]">
                    {shot.fileName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-8 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="studio-glass flex max-h-full max-w-4xl flex-col overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-3">
              <span className="font-numeric text-xs font-medium text-[#F6F4FA]">
                {selected.fileName}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFile(selected.fileName)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/8 px-3 text-xs text-[#F28DCB] hover:bg-white/14"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9892A6] hover:bg-white/10 hover:text-[#F6F4FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={selected.dataUrl}
              alt={selected.fileName}
              className="max-h-[70vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </section>
  )
}
