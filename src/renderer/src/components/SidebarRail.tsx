import { BookOpen, Globe, Home, MessageSquare, Settings } from 'lucide-react'
import type { LinksConfig } from '@shared/types'
import logoUrl from '../assets/logo.png'

export type NavTab = 'home' | 'settings'

interface SidebarRailProps {
  activeTab: NavTab
  links: LinksConfig
  onNavigate: (tab: NavTab) => void
  onOpenExternal: (url: string) => void
}

export function SidebarRail({ activeTab, links, onNavigate, onOpenExternal }: SidebarRailProps) {
  const navBtnClass = (isActive: boolean) =>
    `group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
      isActive
        ? 'bg-[#17171F] text-[#F29BD9]'
        : 'text-[#7F7F90] hover:bg-[#13131A] hover:text-[#F4F4F6]'
    }`

  const quickLinkBtn = (url: string, label: string, Icon: typeof Globe) => {
    if (!url) return null
    return (
      <button
        type="button"
        title={label}
        aria-label={label}
        onClick={() => onOpenExternal(url)}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-[#7F7F90] transition-colors hover:bg-[#17171F] hover:text-[#F29BD9]"
      >
        <Icon className="h-[18px] w-[18px]" />
      </button>
    )
  }

  return (
    <aside className="flex w-[76px] shrink-0 flex-col items-center justify-between border-r border-[#272733] bg-[#0B0B0F] py-5">
      <div className="flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          title="Project 4Edstudio"
          className="h-12 w-12 overflow-hidden rounded-xl border border-[#272733] bg-[#F29BD9] transition-transform hover:scale-[1.03]"
        >
          <img src={logoUrl} alt="4Edstudio Logo" className="h-full w-full object-cover" />
        </button>

        <nav className="flex flex-col items-center gap-2">
          <button
            type="button"
            title="หน้าแรก"
            aria-label="Home"
            onClick={() => onNavigate('home')}
            className={navBtnClass(activeTab === 'home')}
          >
            {activeTab === 'home' && (
              <span
                className="absolute -left-[18px] h-5 w-[3px] rounded-r-full"
                style={{ backgroundColor: 'var(--accent-soft)' }}
              />
            )}
            <Home className="h-5 w-5" />
          </button>

          <button
            type="button"
            title="ตั้งค่า"
            aria-label="Settings"
            onClick={() => onNavigate('settings')}
            className={navBtnClass(activeTab === 'settings')}
          >
            {activeTab === 'settings' && (
              <span
                className="absolute -left-[18px] h-5 w-[3px] rounded-r-full"
                style={{ backgroundColor: 'var(--accent-soft)' }}
              />
            )}
            <Settings className="h-5 w-5" />
          </button>
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        {quickLinkBtn(links.discord, 'Discord', MessageSquare)}
        {quickLinkBtn(links.rules, 'กติกาเซิร์ฟเวอร์', BookOpen)}
        {quickLinkBtn(links.website, 'เว็บไซต์', Globe)}
      </div>
    </aside>
  )
}
