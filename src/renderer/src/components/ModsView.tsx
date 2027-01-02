import { AnimatePresence, motion } from 'motion/react'
import {
  Check,
  Copy,
  FolderOpen,
  Package,
  RefreshCw,
  Search,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { InstalledModInfo } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'

interface ModsViewProps {
  mods: InstalledModInfo[]
  loading: boolean
  copy: UiCopy
  onOpenModsFolder: () => void
  onRefreshMods?: () => void
  onRevealModFile?: (fileName: string) => void
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  } catch {
    return iso.slice(0, 10)
  }
}

function ModIcon({
  src,
  name,
  size = 'md'
}: {
  src?: string
  name: string
  size?: 'md' | 'lg'
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  const dims = size === 'lg' ? 'h-16 w-16 rounded-[10px]' : 'h-11 w-11 rounded-[6px]'
  const iconSize = size === 'lg' ? 'h-7 w-7' : 'h-5 w-5'

  return (
    <div
      className={`surface-2 hairline flex shrink-0 items-center justify-center overflow-hidden ${dims}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Package className={`ink-3 ${iconSize}`} strokeWidth={1.5} />
      )}
    </div>
  )
}

export function ModsView({
  mods,
  loading,
  copy,
  onOpenModsFolder,
  onRefreshMods,
  onRevealModFile
}: ModsViewProps) {
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<'size' | 'name'>('size')
  const [selectedName, setSelectedName] = useState<string>('')
  const [copiedList, setCopiedList] = useState(false)
  const [copiedJar, setCopiedJar] = useState(false)
  const searchRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase()
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const totalBytes = useMemo(
    () => mods.reduce((sum, m) => sum + m.sizeBytes, 0),
    [mods]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = mods.filter(
      (m) =>
        !q ||
        m.fileName.toLowerCase().includes(q) ||
        (m.displayName?.toLowerCase().includes(q) ?? false)
    )
    return [...base].sort((a, b) => {
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes
      const na = (a.displayName || a.fileName).toLowerCase()
      const nb = (b.displayName || b.fileName).toLowerCase()
      return na.localeCompare(nb)
    })
  }, [mods, query, sortBy])

  const activeMod = useMemo(() => {
    return (
      filtered.find((m) => m.fileName === selectedName) ??
      mods.find((m) => m.fileName === selectedName) ??
      filtered[0] ??
      null
    )
  }, [filtered, mods, selectedName])

  const handleCopyList = async () => {
    playClickSound()
    try {
      const text = mods
        .map((m) => `${m.displayName || m.fileName}${m.version ? ` v${m.version.replace(/^v/i, '')}` : ''} (${m.fileName})`)
        .join('\n')
      await navigator.clipboard.writeText(text)
      setCopiedList(true)
      window.setTimeout(() => setCopiedList(false), 1600)
    } catch {
      // Ignore clipboard error
    }
  }

  const handleCopyJar = async (fileName: string) => {
    playClickSound()
    try {
      await navigator.clipboard.writeText(fileName)
      setCopiedJar(true)
      window.setTimeout(() => setCopiedJar(false), 1400)
    } catch {
      // Ignore clipboard error
    }
  }

  return (
    <section className="stage-atmosphere flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-5 sm:p-6">
      {/* Compact Header Bar (no category chips, no colored storage bar) */}
      <div className="tactical-card chamfer-sm flex shrink-0 flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display ink-1 text-[26px] leading-none font-semibold tracking-[-0.02em]">
            Mod
          </h1>
          <span className="font-mono-num ink-accent text-xs">
            {mods.length} files
          </span>
          <span className="font-mono-num ink-3 text-xs">
            {formatSize(totalBytes)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="hairline surface-0 focus-within:border-[var(--accent)] flex h-9 items-center gap-2 rounded-[6px] px-3 transition-colors">
            <Search className="ink-3 h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search (/)"
              className="ink-1 focus-ring w-40 bg-transparent text-xs placeholder:text-[var(--ink-3)]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  playClickSound()
                  setQuery('')
                }}
                className="ink-3 focus-ring rounded-[3px] hover:text-[var(--ink-1)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            )}
          </label>

          <button
            type="button"
            onClick={() => {
              playClickSound()
              setSortBy((s) => (s === 'size' ? 'name' : 'size'))
            }}
            className="btn-quiet font-mono-num h-9 rounded-[6px] px-3 text-xs"
          >
            {sortBy === 'size' ? 'Size ↓' : 'Name A-Z'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyList()}
            disabled={mods.length === 0}
            className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-xs"
          >
            {copiedList ? (
              <Check className="ink-accent h-3.5 w-3.5" strokeWidth={1.6} />
            ) : (
              <Copy className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
            )}
            <span>{copiedList ? copy.copied : 'Copy list'}</span>
          </button>

          {onRefreshMods && (
            <button
              type="button"
              aria-label="Refresh mods"
              onClick={() => {
                playClickSound()
                onRefreshMods()
              }}
              className="btn-quiet flex h-9 w-9 items-center justify-center rounded-[6px]"
            >
              <RefreshCw
                className={`ink-2 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                strokeWidth={1.6}
              />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playClickSound()
              onOpenModsFolder()
            }}
            className="btn-play-tactical chamfer-sm focus-ring inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
          >
            <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>{copy.openFolder}</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Loadout Split */}
      {loading ? (
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="tactical-card h-20 rounded-[8px]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="tactical-card flex flex-1 items-center justify-center rounded-[8px]">
          <p className="ink-3 text-sm">{copy.modsEmpty}</p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
          {/* Left Mod Grid */}
          <div className="studio-scroll flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filtered.map((mod) => {
                const title = mod.displayName || mod.fileName
                const isSelected = activeMod?.fileName === mod.fileName
                return (
                  <button
                    key={mod.fileName}
                    type="button"
                    onClick={() => {
                      playClickSound()
                      setSelectedName(mod.fileName)
                    }}
                    className={`focus-ring relative flex items-center gap-3 overflow-hidden rounded-[8px] p-3.5 text-left transition-transform duration-150 hover:-translate-y-0.5 ${
                      isSelected ? 'tactical-card-active' : 'tactical-card hover:border-[var(--line-strong)]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="mod-selected-rail"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="bg-accent absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-[2px]"
                        aria-hidden="true"
                      />
                    )}
                    <ModIcon src={mod.iconDataUrl} name={title} />
                    <div className="min-w-0 flex-1">
                      <p className="ink-1 truncate text-[13px] font-semibold">{title}</p>
                      <div className="font-mono-num mt-1 flex items-center justify-between gap-2 text-[11px]">
                        <span className="ink-3 truncate">
                          {mod.version ? `v${mod.version.replace(/^v/i, '')}` : mod.fileName}
                        </span>
                        <span className="ink-2 shrink-0">{formatSize(mod.sizeBytes)}</span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right Inspector Dossier */}
          <aside className="tactical-card chamfer hidden w-[308px] shrink-0 flex-col p-5 lg:flex">
            <AnimatePresence mode="wait">
              {activeMod && (
                <motion.div
                  key={activeMod.fileName}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex h-full flex-col justify-between gap-4"
                >
                  <div className="space-y-4">
                    <ModIcon
                      src={activeMod.iconDataUrl}
                      name={activeMod.displayName || activeMod.fileName}
                      size="lg"
                    />

                    <div>
                      <h2 className="font-display ink-1 text-lg leading-snug font-semibold">
                        {activeMod.displayName || activeMod.fileName}
                      </h2>
                    </div>

                    <div className="hairline-t hairline-b grid grid-cols-2 gap-3 py-3 font-mono-num text-xs">
                      <div>
                        <p className="ink-3 text-[11px]">Version</p>
                        <p className="ink-1 mt-0.5">
                          {activeMod.version ? `v${activeMod.version.replace(/^v/i, '')}` : 'n/a'}
                        </p>
                      </div>
                      <div>
                        <p className="ink-3 text-[11px]">File size</p>
                        <p className="ink-1 mt-0.5">{formatSize(activeMod.sizeBytes)}</p>
                      </div>
                      <div className="col-span-2">
                        <p className="ink-3 text-[11px]">Updated</p>
                        <p className="ink-2 mt-0.5">{formatDate(activeMod.modifiedAt)}</p>
                      </div>
                    </div>

                    <div>
                      <p className="ink-3 text-[11px]">Filename</p>
                      <p className="surface-0 hairline font-mono-num ink-2 mt-1.5 rounded-[6px] p-2.5 text-[11px] break-all">
                        {activeMod.fileName}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyJar(activeMod.fileName)}
                      className="btn-play-tactical chamfer-sm focus-ring inline-flex h-9 w-full items-center justify-center gap-1.5 text-xs font-semibold"
                    >
                      {copiedJar ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                      )}
                      <span>{copiedJar ? copy.copied : 'Copy filename'}</span>
                    </button>

                    {onRevealModFile && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound()
                          onRevealModFile(activeMod.fileName)
                        }}
                        className="btn-quiet inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[6px] text-xs"
                      >
                        <FolderOpen className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Reveal in Explorer</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </aside>
        </div>
      )}
    </section>
  )
}
