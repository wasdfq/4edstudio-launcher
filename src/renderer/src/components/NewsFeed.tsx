import { ArrowUpRight } from 'lucide-react'
import type { NewsItem } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'

interface NewsFeedProps {
  items: NewsItem[]
  copy: UiCopy
  onOpenExternal: (url: string) => void
}

export function NewsFeed({ items, copy, onOpenExternal }: NewsFeedProps) {
  return (
    <aside className="relative z-10 flex w-[34%] min-w-[290px] max-w-[380px] flex-col border-l border-[rgba(255,255,255,0.06)] bg-[#13111A]/80 backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.06)] px-5 py-4">
        <h2 className="font-display text-sm font-semibold text-[#F6F4FA]">{copy.changelogTitle}</h2>
        <span className="font-numeric rounded-full bg-white/6 px-2 py-0.5 text-[11px] text-[#A8A1B8]">
          {items.length}
        </span>
      </div>

      <div className="studio-scroll flex-1 space-y-3 overflow-y-auto p-4">
        {items.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#898299]">—</div>
        ) : (
          items.map((item) => (
            <article
              key={item.id}
              onMouseEnter={playHoverSound}
              className="studio-glass studio-card-hover overflow-hidden rounded-xl"
            >
              {item.imageUrl && (
                <div className="h-24 w-full overflow-hidden bg-[#1B1826]">
                  <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
                </div>
              )}

              <div className="p-4">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className="rounded-md px-2 py-0.5 font-semibold"
                    style={{
                      backgroundColor:
                        item.kind === 'changelog'
                          ? 'rgba(167, 139, 250, 0.16)'
                          : 'rgba(242, 141, 203, 0.16)',
                      color: item.kind === 'changelog' ? 'var(--accent-2)' : 'var(--accent)'
                    }}
                  >
                    {item.tag || (item.kind === 'changelog' ? 'Patch' : 'Update')}
                  </span>
                  <span className="font-numeric text-[#898299]">{item.date}</span>
                </div>

                <h3 className="font-display mt-2 text-[15px] font-semibold leading-snug text-[#F6F4FA]">
                  {item.title}
                </h3>

                {item.summary && (
                  <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[#A8A1B8]">
                    {item.summary}
                  </p>
                )}

                {item.url && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound()
                      onOpenExternal(item.url)
                    }}
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#F28DCB] transition-opacity hover:opacity-80"
                  >
                    {copy.readMore}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </aside>
  )
}
