import { FolderOpen, Package, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { InstalledModInfo } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'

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

export function ModsView({ mods, loading, copy, onOpenModsFolder }: ModsViewProps) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return mods
    return mods.filter((m) => m.fileName.toLowerCase().includes(q))
  }, [mods, query])

  return (
    <section className="studio-scroll flex-1 overflow-y-auto bg-transparent px-9 py-7">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-[-0.02em] text-[#F6F4FA]">
              {copy.modsTitle}
            </h1>
            <p className="font-numeric mt-1 text-xs text-[#9892A6]">
              {mods.length} .jar
            </p>
          </div>

          <button
            type="button"
            onMouseEnter={playHoverSound}
            onClick={() => {
              playClickSound()
              onOpenModsFolder()
            }}
            className="studio-glass inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-medium text-[#F6F4FA] hover:border-[#F28DCB]/50"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#F28DCB]" />
            {copy.openFolder}
          </button>
        </div>

        <div className="studio-glass flex items-center gap-2.5 rounded-xl px-4 py-2.5">
          <Search className="h-4 w-4 text-[#898299]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.modsSearch}
            className="w-full bg-transparent text-sm text-[#F6F4FA] placeholder-[#7D778C] outline-none"
          />
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer h-16 rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="studio-glass flex flex-col items-center justify-center rounded-2xl py-16 text-center">
            <Package className="h-8 w-8 text-[#7D778C]" />
            <p className="mt-3 text-sm text-[#A8A1B8]">{copy.modsEmpty}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filtered.map((mod) => (
              <div
                key={mod.fileName}
                onMouseEnter={playHoverSound}
                className="studio-glass studio-card-hover flex items-center justify-between gap-3 rounded-xl px-4 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F28DCB]/12 text-[#F28DCB]">
                    <Package className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-numeric text-xs font-semibold text-[#F6F4FA]">
                      {mod.fileName}
                    </p>
                    <p className="font-numeric mt-0.5 text-[11px] text-[#898299]">
                      {formatSize(mod.sizeBytes)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
