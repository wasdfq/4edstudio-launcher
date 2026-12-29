import { ArrowUpRight } from 'lucide-react'
import type { NewsItem } from '@shared/types'

interface NewsFeedProps {
  news: NewsItem[]
  onOpenExternal: (url: string) => void
}

export function NewsFeed({ news, onOpenExternal }: NewsFeedProps) {
  return (
    <aside className="flex w-[35%] min-w-[300px] max-w-[390px] flex-col border-l border-[#272733] bg-[#101015]">
      <div className="flex items-center justify-between border-b border-[#272733] px-6 py-4">
        <h2 className="font-display text-sm font-semibold text-[#F4F4F6]">ข่าวสารและอัปเดต</h2>
        <span className="text-xs text-[#7F7F90]">{news.length} รายการ</span>
      </div>

      <div className="studio-scroll flex-1 overflow-y-auto px-6 py-2">
        {news.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#7F7F90]">
            ยังไม่มีประกาศใหม่ในขณะนี้
          </div>
        ) : (
          <ul className="divide-y divide-[#22222D]">
            {news.map((item) => {
              const clickable = Boolean(item.url)
              return (
                <li key={item.id} className="py-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#8E8E9E]">
                    <span
                      className="rounded px-2 py-0.5 font-medium"
                      style={{
                        backgroundColor: 'rgba(227, 77, 168, 0.14)',
                        color: 'var(--accent-soft)'
                      }}
                    >
                      {item.tag || 'Update'}
                    </span>
                    <span>{item.date}</span>
                  </div>

                  <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-[#F4F4F6]">
                    {item.title}
                  </h3>

                  {item.summary && (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#9A9AAA]">
                      {item.summary}
                    </p>
                  )}

                  {clickable && (
                    <button
                      type="button"
                      onClick={() => onOpenExternal(item.url)}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#F29BD9] transition-opacity hover:opacity-80"
                    >
                      อ่านรายละเอียด
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
