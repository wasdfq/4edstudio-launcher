import { FolderOpen, Package, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { InstalledModInfo } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'

interface ModsViewProps {
  mods: InstalledModInfo[]
  loading: boolean
  copy: UiCopy
  onOpenModsFolder: () => void
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function ModIcon({ src, name }: { src?: string; name: string }) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  return (
    <div className="surface-2 hairline flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[4px]">
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Package className="ink-3 h-4 w-4" strokeWidth={1.5} />
      )}
    </div>
  )
}

export function ModsView({ mods, loading, copy, onOpenModsFolder }: ModsViewProps) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return mods
    return mods.filter(
      (m) =>
        m.fileName.toLowerCase().includes(q) ||
        (m.displayName?.toLowerCase().includes(q) ?? false)
    )
  }, [mods, query])

  return (
    <section className="studio-scroll surface-0 flex-1 overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="hairline-b flex flex-wrap items-end justify-between gap-4 pb-5">
          <div>
            <h1 className="font-display ink-1 text-[32px] leading-tight font-medium tracking-[-0.02em]">
              {copy.modsTitle}
            </h1>
            <p className="font-mono-num ink-3 mt-1 text-xs">{mods.length} files</p>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="hairline surface-1 focus-within:border-[var(--accent)] flex h-9 items-center gap-2 rounded-[4px] px-3">
              <Search className="ink-3 h-3.5 w-3.5" strokeWidth={1.5} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="ink-1 focus-ring w-48 bg-transparent text-xs placeholder:text-[var(--ink-3)]"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                playClickSound()
                onOpenModsFolder()
              }}
              className="btn-quiet inline-flex h-9 items-center gap-2 rounded-[4px] px-3.5 text-xs font-medium"
            >
              <FolderOpen className="ink-2 h-3.5 w-3.5" strokeWidth={1.5} />
              {copy.openFolder}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="surface-1 hairline h-14" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="hairline surface-1 py-16 text-center">
            <p className="ink-3 text-sm">{copy.modsEmpty}</p>
          </div>
        ) : (
          <div>
            <div className="hairline-b font-mono-num ink-3 grid grid-cols-[52px_1fr_100px] px-3 pb-2 text-[11px]">
              <span>Icon</span>
              <span>Mod</span>
              <span className="text-right">Size</span>
            </div>
            <ul>
              {filtered.map((mod) => {
                const title = mod.displayName || mod.fileName
                return (
                  <li
                    key={mod.fileName}
                    className="hairline-b grid grid-cols-[52px_1fr_100px] items-center px-3 py-2.5 transition-colors hover:bg-[var(--bg-1)]"
                  >
                    <ModIcon src={mod.iconDataUrl} name={title} />

                    <div className="min-w-0 pr-4">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="ink-1 truncate text-[13px] font-medium">{title}</span>
                        {mod.version && (
                          <span className="font-mono-num ink-3 shrink-0 text-[11px]">
                            v{mod.version.replace(/^v/i, '')}
                          </span>
                        )}
                      </div>
                      {mod.displayName && (
                        <p className="font-mono-num ink-3 mt-0.5 truncate text-[11px]">
                          {mod.fileName}
                        </p>
                      )}
                    </div>

                    <span className="font-mono-num ink-2 text-right text-xs">
                      {formatSize(mod.sizeBytes)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
