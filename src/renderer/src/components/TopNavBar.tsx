import { motion } from 'motion/react'
import { Minus, Square, User, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { DetectedPlayer, LinksConfig, WindowControlAction } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playToggleSound } from '../lib/ui-sound'
import logoUrl from '../assets/logo.png'

export type NavTab = 'home' | 'mods' | 'screenshots' | 'settings'

interface TopNavBarProps {
  projectName: string
  activeTab: NavTab
  links: LinksConfig
  player: DetectedPlayer | null
  bgmEnabled?: boolean
  copy: UiCopy
  onNavigate: (tab: NavTab) => void
  onOpenExternal: (url: string) => void
  onToggleBgm?: () => void
  onSwitchAccount: () => void
  onControl: (action: WindowControlAction) => void
}

export function TopNavBar({
  projectName,
  activeTab,
  links,
  player,
  bgmEnabled = true,
  copy,
  onNavigate,
  onOpenExternal,
  onToggleBgm,
  onSwitchAccount,
  onControl
}: TopNavBarProps) {
  const [avatarFailed, setAvatarFailed] = useState(false)

  useEffect(() => {
    setAvatarFailed(false)
  }, [player?.uuid, player?.name])

  const tabs: Array<{ id: NavTab; label: string }> = [
    { id: 'home', label: copy.navHome },
    { id: 'mods', label: copy.navMods },
    { id: 'screenshots', label: copy.navScreenshots },
    { id: 'settings', label: copy.navSettings }
  ]

  const avatarUrl = player
    ? `https://mc-heads.net/avatar/${encodeURIComponent(player.uuid || player.name)}/48`
    : ''

  return (
    <header className="window-drag surface-0 hairline-b relative z-30 flex h-12 shrink-0 items-center justify-between pl-4 select-none">
      {/* Brand mark */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            playClickSound()
            onNavigate('home')
          }}
          className="window-no-drag focus-ring flex items-center gap-2.5 rounded-[4px]"
        >
          <img
            src={logoUrl}
            alt={projectName}
            className="h-6 w-6 rounded-[4px] object-cover"
          />
          <span className="font-display ink-1 text-[13px] font-medium tracking-[-0.01em]">
            {projectName}
          </span>
        </button>
      </div>

      {/* Editorial index navigation */}
      <nav className="window-no-drag flex h-full items-center gap-1">
        {tabs.map((item) => {
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playClickSound()
                onNavigate(item.id)
              }}
              className={`focus-ring relative flex h-full items-center px-3.5 text-[13px] transition-colors ${
                isActive ? 'ink-1 font-medium' : 'ink-3 hover:text-[var(--ink-1)]'
              }`}
            >
              <span>{item.label}</span>
              {isActive && (
                <motion.span
                  layoutId="top-nav-line"
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-accent absolute right-2 bottom-0 left-2 h-[1px]"
                />
              )}
            </button>
          )
        })}
      </nav>

      {/* Right links + account + window controls */}
      <div className="window-no-drag flex h-full items-center">
        <div className="flex items-center gap-3 pr-4">
          {links.discord && (
            <button
              type="button"
              onClick={() => {
                playClickSound()
                onOpenExternal(links.discord)
              }}
              className="focus-ring ink-3 rounded-[4px] text-xs transition-colors hover:text-[var(--ink-1)]"
            >
              {copy.navDiscord}
            </button>
          )}
          {links.rules && (
            <button
              type="button"
              onClick={() => {
                playClickSound()
                onOpenExternal(links.rules)
              }}
              className="focus-ring ink-3 rounded-[4px] text-xs transition-colors hover:text-[var(--ink-1)]"
            >
              {copy.navRules}
            </button>
          )}

          {onToggleBgm && (
            <button
              type="button"
              title={copy.bgmMuteTitle}
              aria-label={copy.bgmMuteTitle}
              aria-pressed={bgmEnabled}
              onClick={() => {
                playToggleSound(!bgmEnabled)
                onToggleBgm()
              }}
              className={`focus-ring flex h-7 w-7 items-center justify-center rounded-[4px] transition-colors hover:text-[var(--ink-1)] ${
                bgmEnabled ? 'ink-2' : 'ink-3'
              }`}
            >
              {bgmEnabled ? (
                <Volume2 className="h-[15px] w-[15px]" strokeWidth={1.5} />
              ) : (
                <VolumeX className="h-[15px] w-[15px]" strokeWidth={1.5} />
              )}
            </button>
          )}

          <button
            type="button"
            title={copy.switchAccount}
            onClick={() => {
              playClickSound()
              onSwitchAccount()
            }}
            className="focus-ring hairline surface-1 flex h-7 items-center gap-2 rounded-[4px] px-2 transition-colors hover:border-[var(--line-strong)]"
          >
            {player && !avatarFailed ? (
              <img
                src={avatarUrl}
                alt={player.name}
                onError={() => setAvatarFailed(true)}
                className="h-4 w-4 rounded-[2px] object-cover"
              />
            ) : (
              <span className="flex items-center gap-1.5">
                {!player && <span className="bg-accent h-1.5 w-1.5 rounded-full" />}
                <User className="ink-3 h-3.5 w-3.5" />
              </span>
            )}
            <span className="font-mono-num ink-2 max-w-[108px] truncate text-[11px]">
              {player ? player.name : copy.connectAccount}
            </span>
          </button>
        </div>

        <div className="hairline-l flex h-full items-center">
          <button
            type="button"
            aria-label="Minimize"
            onClick={() => onControl('minimize')}
            className="focus-ring ink-3 flex h-full w-10 items-center justify-center transition-colors hover:bg-[var(--bg-2)] hover:text-[var(--ink-1)]"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="Maximize"
            onClick={() => onControl('maximize')}
            className="focus-ring ink-3 flex h-full w-10 items-center justify-center transition-colors hover:bg-[var(--bg-2)] hover:text-[var(--ink-1)]"
          >
            <Square className="h-3 w-3" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onControl('close')}
            className="focus-ring ink-3 flex h-full w-10 items-center justify-center transition-colors hover:bg-[var(--err)] hover:text-white"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </header>
  )
}
