import { motion } from 'motion/react'
import {
  BookOpen,
  Camera,
  Globe,
  Home,
  MessageSquare,
  Package,
  Settings,
  User
} from 'lucide-react'
import { useState } from 'react'
import type { DetectedPlayer, LinksConfig } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'
import logoUrl from '../assets/logo.png'

export type NavTab = 'home' | 'mods' | 'screenshots' | 'settings'

interface SidebarRailProps {
  activeTab: NavTab
  links: LinksConfig
  player: DetectedPlayer | null
  copy: UiCopy
  onNavigate: (tab: NavTab) => void
  onOpenExternal: (url: string) => void
  onSwitchAccount: () => void
}

function getAvatarUrl(player: DetectedPlayer | null): string {
  if (!player) return ''
  const key = player.uuid || player.name
  return `https://mc-heads.net/avatar/${encodeURIComponent(key)}/64`
}

export function SidebarRail({
  activeTab,
  links,
  player,
  copy,
  onNavigate,
  onOpenExternal,
  onSwitchAccount
}: SidebarRailProps) {
  const [avatarFailed, setAvatarFailed] = useState(false)

  const navItems: Array<{ id: NavTab; label: string; Icon: typeof Home }> = [
    { id: 'home', label: copy.navHome, Icon: Home },
    { id: 'mods', label: copy.navMods, Icon: Package },
    { id: 'screenshots', label: copy.navScreenshots, Icon: Camera },
    { id: 'settings', label: copy.navSettings, Icon: Settings }
  ]

  const quickLinks: Array<{ url: string; label: string; Icon: typeof Globe }> = [
    { url: links.discord, label: copy.navDiscord, Icon: MessageSquare },
    { url: links.rules, label: copy.navRules, Icon: BookOpen },
    { url: links.website, label: copy.navWeb, Icon: Globe }
  ].filter((item) => Boolean(item.url))

  return (
    <aside className="relative z-20 flex w-[76px] shrink-0 flex-col items-center justify-between border-r border-[rgba(255,255,255,0.06)] bg-[#0E0C14]/85 py-4 backdrop-blur-xl">
      <div className="flex flex-col items-center gap-5">
        <button
          type="button"
          onClick={() => {
            playClickSound()
            onNavigate('home')
          }}
          title="Project 4Edstudio"
          className="h-12 w-12 overflow-hidden rounded-2xl border border-white/10 bg-[#F28DCB] transition-transform duration-200 hover:scale-[1.05]"
          style={{ boxShadow: '0 0 18px rgba(242,141,203,0.22)' }}
        >
          <img src={logoUrl} alt="4Edstudio Logo" className="h-full w-full object-cover" />
        </button>

        <nav className="flex flex-col items-center gap-1.5">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeTab === id
            return (
              <div key={id} className="group relative flex items-center">
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-bar"
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="absolute -left-[16px] h-6 w-[3px] rounded-r-full"
                    style={{
                      background: 'linear-gradient(180deg, var(--accent), var(--accent-2))',
                      boxShadow: '0 0 12px var(--glow)'
                    }}
                  />
                )}
                <button
                  type="button"
                  aria-label={label}
                  onMouseEnter={playHoverSound}
                  onClick={() => {
                    playClickSound()
                    onNavigate(id)
                  }}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-150 ${
                    isActive
                      ? 'bg-[#1F1A2C] text-[#F28DCB] shadow-[0_0_20px_-6px_rgba(242,141,203,0.45)]'
                      : 'text-[#898299] hover:bg-white/5 hover:text-[#F6F4FA]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </button>
                {/* Hover tooltip */}
                <span className="pointer-events-none absolute left-[54px] z-40 whitespace-nowrap rounded-lg border border-white/10 bg-[#1B1826]/95 px-2.5 py-1 text-xs font-medium text-[#F6F4FA] opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-1 group-hover:opacity-100">
                  {label}
                </span>
              </div>
            )
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        {quickLinks.map(({ url, label, Icon }) => (
          <div key={label} className="group relative flex items-center">
            <button
              type="button"
              aria-label={label}
              onMouseEnter={playHoverSound}
              onClick={() => {
                playClickSound()
                onOpenExternal(url)
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#898299] transition-colors hover:bg-white/5 hover:text-[#F28DCB]"
            >
              <Icon className="h-[17px] w-[17px]" />
            </button>
            <span className="pointer-events-none absolute left-[50px] z-40 whitespace-nowrap rounded-lg border border-white/10 bg-[#1B1826]/95 px-2.5 py-1 text-xs font-medium text-[#F6F4FA] opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-1 group-hover:opacity-100">
              {label}
            </span>
          </div>
        ))}

        {/* Player skin head + account switch trigger */}
        <div className="group relative mt-1 flex items-center border-t border-white/8 pt-3">
          <button
            type="button"
            aria-label={copy.switchAccount}
            onMouseEnter={playHoverSound}
            onClick={() => {
              playClickSound()
              onSwitchAccount()
            }}
            className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#1B1826] transition-transform hover:scale-[1.06] hover:border-[#F28DCB]/60"
          >
            {player && !avatarFailed ? (
              <img
                src={getAvatarUrl(player)}
                alt={player.name}
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-4 w-4 text-[#F28DCB]" />
            )}
          </button>
          <div className="pointer-events-none absolute left-[54px] z-40 whitespace-nowrap rounded-lg border border-white/10 bg-[#1B1826]/95 px-3 py-1.5 text-left opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-1 group-hover:opacity-100">
            <p className="text-xs font-semibold text-[#F6F4FA]">
              {player ? player.name : 'Official Account'}
            </p>
            <p className="text-[10px] text-[#9892A6]">{copy.switchAccount}</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
