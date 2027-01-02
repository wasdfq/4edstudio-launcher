import { AnimatePresence, motion } from 'motion/react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FolderOpen,
  LayoutGrid,
  Maximize2,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ScreenshotInfo } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'

interface ScreenshotsViewProps {
  screenshots: ScreenshotInfo[]
  loading: boolean
  copy: UiCopy
  onOpenFolder: () => void
  onOpenFile: (fileName: string) => void
  onRefresh?: () => void
  onCopyImage?: (fileName: string) => Promise<boolean>
  onDeleteFile?: (fileName: string) => Promise<boolean>
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso.slice(0, 16).replace('T', ' ')
  }
}

export function ScreenshotsView({
  screenshots,
  loading,
  copy,
  onOpenFolder,
  onOpenFile,
  onRefresh,
  onCopyImage,
  onDeleteFile
}: ScreenshotsViewProps) {
  const [activeIdx, setActiveIdx] = useState(0)
  const [viewMode, setViewMode] = useState<'cinema' | 'grid'>('cinema')
  const [fullscreen, setFullscreen] = useState(false)
  const [copiedFile, setCopiedFile] = useState('')
  const [confirmDeleteFile, setConfirmDeleteFile] = useState('')

  useEffect(() => {
    if (activeIdx >= screenshots.length && screenshots.length > 0) {
      setActiveIdx(screenshots.length - 1)
    }
  }, [screenshots.length, activeIdx])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (fullscreen && e.key === 'Escape') {
        setFullscreen(false)
        return
      }
      if (screenshots.length === 0 || viewMode !== 'cinema') return
      if (e.key === 'ArrowLeft') {
        setConfirmDeleteFile('')
        setActiveIdx((i) => (i - 1 + screenshots.length) % screenshots.length)
      } else if (e.key === 'ArrowRight') {
        setConfirmDeleteFile('')
        setActiveIdx((i) => (i + 1) % screenshots.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen, screenshots.length, viewMode])

  const current = screenshots[activeIdx] ?? screenshots[0] ?? null

  const handlePrev = () => {
    if (screenshots.length === 0) return
    playClickSound()
    setConfirmDeleteFile('')
    setActiveIdx((i) => (i - 1 + screenshots.length) % screenshots.length)
  }

  const handleNext = () => {
    if (screenshots.length === 0) return
    playClickSound()
    setConfirmDeleteFile('')
    setActiveIdx((i) => (i + 1) % screenshots.length)
  }

  const handleCopy = async (fileName: string) => {
    if (!onCopyImage) return
    playClickSound()
    const ok = await onCopyImage(fileName)
    if (ok) {
      setCopiedFile(fileName)
      window.setTimeout(() => setCopiedFile(''), 1800)
    }
  }

  const handleDelete = async (fileName: string) => {
    if (!onDeleteFile) return
    playClickSound()
    if (confirmDeleteFile !== fileName) {
      setConfirmDeleteFile(fileName)
      return
    }
    setConfirmDeleteFile('')
    await onDeleteFile(fileName)
  }

  if (loading) {
    return (
      <section className="stage-atmosphere flex min-h-0 flex-1 flex-col gap-4 p-6">
        <div className="tactical-card flex-1 rounded-[10px]" />
        <div className="flex h-24 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="tactical-card w-40 rounded-[6px]" />
          ))}
        </div>
      </section>
    )
  }

  if (screenshots.length === 0) {
    return (
      <section className="stage-atmosphere flex min-h-0 flex-1 items-center justify-center p-6">
        <div className="tactical-card chamfer flex flex-col items-center gap-3 px-10 py-14 text-center">
          <kbd className="hairline-strong surface-2 font-mono-num ink-1 rounded-[6px] px-3 py-1 text-xs">
            F2
          </kbd>
          <p className="ink-2 max-w-sm text-xs">{copy.shotsEmpty}</p>
          <button
            type="button"
            onClick={() => {
              playClickSound()
              onOpenFolder()
            }}
            className="btn-quiet mt-2 inline-flex h-9 items-center gap-2 rounded-[6px] px-4 text-xs"
          >
            <FolderOpen className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
            <span>{copy.openFolder}</span>
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="stage-atmosphere flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-5 sm:p-6">
      {viewMode === 'grid' ? (
        <>
          <div className="tactical-card chamfer-sm flex shrink-0 items-center justify-between gap-3 px-5 py-3">
            <div className="flex items-baseline gap-3">
              <h1 className="font-display ink-1 text-[22px] leading-none font-semibold">
                {copy.shotsTitle}
              </h1>
              <span className="font-mono-num ink-accent text-xs">
                {screenshots.length} captures
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playClickSound()
                  setViewMode('cinema')
                }}
                className="btn-quiet h-8 rounded-[6px] px-3 text-xs"
              >
                Filmstrip View
              </button>
              {onRefresh && (
                <button
                  type="button"
                  aria-label="Refresh screenshots"
                  onClick={() => {
                    playClickSound()
                    onRefresh()
                  }}
                  className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[6px]"
                >
                  <RefreshCw className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playClickSound()
                  onOpenFolder()
                }}
                className="btn-play-tactical chamfer-sm focus-ring inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-semibold"
              >
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>{copy.openFolder}</span>
              </button>
            </div>
          </div>

          <div className="studio-scroll flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {screenshots.map((shot, idx) => (
                <button
                  key={shot.fileName}
                  type="button"
                  onClick={() => {
                    playClickSound()
                    setActiveIdx(idx)
                    setViewMode('cinema')
                  }}
                  className="tactical-card focus-ring overflow-hidden rounded-[8px] text-left transition-transform duration-150 hover:-translate-y-0.5 hover:border-[var(--accent)]"
                >
                  <div className="relative aspect-video w-full overflow-hidden">
                    <img
                      src={shot.dataUrl}
                      alt={shot.fileName}
                      className="h-full w-full object-cover"
                    />
                    <span className="surface-0 font-mono-num ink-accent absolute top-2 left-2 rounded-[3px] px-1.5 py-0.5 text-[11px]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="font-mono-num ink-1 truncate text-[11px]">
                      {shot.fileName}
                    </span>
                    <span className="font-mono-num ink-3 shrink-0 text-[11px]">
                      {formatSize(shot.sizeBytes)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Featured Widescreen Viewfinder Stage */}
          <div className="tactical-card chamfer relative flex min-h-0 flex-1 overflow-hidden bg-black">
            <AnimatePresence mode="wait">
              {current && (
                <motion.img
                  key={current.fileName}
                  src={current.dataUrl}
                  alt={current.fileName}
                  initial={{ opacity: 0.25, scale: 1.015 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.2 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full object-contain"
                />
              )}
            </AnimatePresence>

            {/* Edge readability gradient */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, var(--depth-vignette) 0%, transparent 22%, transparent 68%, var(--depth-vignette) 100%)'
              }}
              aria-hidden="true"
            />

            {/* Viewfinder corner L-brackets */}
            <span className="border-accent pointer-events-none absolute top-4 left-4 h-4 w-4 border-t-2 border-l-2" aria-hidden="true" />
            <span className="border-accent pointer-events-none absolute top-4 right-4 h-4 w-4 border-t-2 border-r-2" aria-hidden="true" />
            <span className="border-accent pointer-events-none absolute bottom-4 left-4 h-4 w-4 border-b-2 border-l-2" aria-hidden="true" />
            <span className="border-accent pointer-events-none absolute right-4 bottom-4 h-4 w-4 border-r-2 border-b-2" aria-hidden="true" />

            {/* Top Viewfinder Overlay */}
            <div className="absolute top-5 right-6 left-6 flex items-center justify-between gap-3">
              <div className="glass-hud chamfer-sm flex items-center gap-3 px-3.5 py-1.5">
                <span className="font-mono-num ink-accent text-xs font-semibold">
                  {String(activeIdx + 1).padStart(2, '0')} / {String(screenshots.length).padStart(2, '0')}
                </span>
                <span className="ink-1 font-display text-xs font-medium">{copy.shotsTitle}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound()
                    setViewMode('grid')
                  }}
                  className="glass-hud focus-ring inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-xs text-[var(--ink-1)] transition-colors hover:border-[var(--accent)]"
                >
                  <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.6} />
                  <span>Grid View</span>
                </button>
                {onRefresh && (
                  <button
                    type="button"
                    aria-label="Refresh screenshots"
                    onClick={() => {
                      playClickSound()
                      onRefresh()
                    }}
                    className="glass-hud focus-ring flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--ink-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink-1)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playClickSound()
                    onOpenFolder()
                  }}
                  className="glass-hud focus-ring inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-xs text-[var(--ink-1)] transition-colors hover:border-[var(--accent)]"
                >
                  <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.6} />
                  <span>{copy.openFolder}</span>
                </button>
              </div>
            </div>

            {/* Prev / Next Navigation */}
            {screenshots.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous screenshot"
                  onClick={handlePrev}
                  className="glass-hud focus-ring absolute top-1/2 left-5 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--ink-1)] transition-colors hover:border-[var(--accent)]"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  aria-label="Next screenshot"
                  onClick={handleNext}
                  className="glass-hud focus-ring absolute top-1/2 right-5 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--ink-1)] transition-colors hover:border-[var(--accent)]"
                >
                  <ChevronRight className="h-5 w-5" strokeWidth={1.7} />
                </button>
              </>
            )}

            {/* Bottom Floating Action Dock */}
            {current && (
              <div className="absolute right-6 bottom-5 left-6 flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono-num ink-1 truncate text-xs font-medium">
                    {current.fileName}
                  </p>
                  <p className="font-mono-num ink-2 text-[11px]">
                    {formatDateTime(current.modifiedAt)} {formatSize(current.sizeBytes)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onCopyImage && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(current.fileName)}
                      className="btn-play-tactical chamfer-sm focus-ring inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
                    >
                      {copiedFile === current.fileName ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                      )}
                      <span>
                        {copiedFile === current.fileName ? 'Copied to clipboard' : 'Copy to Discord'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      playClickSound()
                      setFullscreen(true)
                    }}
                    className="glass-hud focus-ring inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3.5 text-xs text-[var(--ink-1)] transition-colors hover:border-[var(--accent)]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>Fullscreen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playClickSound()
                      onOpenFile(current.fileName)
                    }}
                    className="glass-hud focus-ring inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-xs text-[var(--ink-1)] transition-colors hover:border-[var(--accent)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>Open</span>
                  </button>

                  {onDeleteFile && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(current.fileName)}
                      className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-[6px] border px-3.5 text-xs font-medium transition-colors ${
                        confirmDeleteFile === current.fileName
                          ? 'bg-err border-[var(--err)] text-[var(--ink-1)]'
                          : 'glass-hud ink-err hover:border-[var(--err)]'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                      <span>
                        {confirmDeleteFile === current.fileName ? 'Confirm delete?' : 'Delete'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Horizontal Filmstrip Reel */}
          <div className="studio-scroll flex h-[92px] shrink-0 items-center gap-3 overflow-x-auto pb-1">
            {screenshots.map((shot, idx) => {
              const active = idx === activeIdx
              return (
                <button
                  key={shot.fileName}
                  type="button"
                  onClick={() => {
                    playClickSound()
                    setConfirmDeleteFile('')
                    setActiveIdx(idx)
                  }}
                  className={`focus-ring relative h-[80px] w-[142px] shrink-0 overflow-hidden rounded-[6px] border transition-transform duration-150 ${
                    active
                      ? 'border-[var(--accent)] scale-[1.03]'
                      : 'border-[var(--line)] opacity-65 hover:opacity-100'
                  }`}
                >
                  <img
                    src={shot.dataUrl}
                    alt={shot.fileName}
                    className="h-full w-full object-cover"
                  />
                  <span className="surface-0 font-mono-num ink-1 absolute bottom-1 left-1.5 rounded-[2px] px-1 text-[11px]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* Fullscreen Lightbox */}
      <AnimatePresence>
        {fullscreen && current && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setFullscreen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-6"
          >
            <button
              type="button"
              aria-label="Close fullscreen"
              onClick={() => setFullscreen(false)}
              className="btn-quiet absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full"
            >
              <X className="h-5 w-5" strokeWidth={1.6} />
            </button>
            <motion.img
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              src={current.dataUrl}
              alt={current.fileName}
              onClick={(e) => e.stopPropagation()}
              className="hairline-strong max-h-[88vh] max-w-[92vw] rounded-[8px] object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
