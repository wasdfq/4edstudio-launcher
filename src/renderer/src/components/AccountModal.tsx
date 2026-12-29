import { ArrowUpRight, ExternalLink, Loader2, RefreshCw, Unlink, User, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import type { DetectedPlayer, LinkUsernameResult } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playSuccessSound } from '../lib/ui-sound'

const OFFICIAL_DOWNLOAD_URL = 'https://www.minecraft.net/download'

interface AccountModalProps {
  open: boolean
  player: DetectedPlayer | null
  launcherDetected: boolean
  copy: UiCopy
  onLinkUsername: (username: string) => Promise<LinkUsernameResult>
  onUnlinkManual: () => Promise<void>
  onOpenOfficialLauncher: () => Promise<{ launched: boolean; error?: string }>
  onRedetectOfficial: () => Promise<{ found: boolean; player: DetectedPlayer | null }>
  onOpenSettings: () => void
  onOpenExternal: (url: string) => void
  onClose: () => void
}

export function AccountModal({
  open,
  player,
  launcherDetected,
  copy,
  onLinkUsername,
  onUnlinkManual,
  onOpenOfficialLauncher,
  onRedetectOfficial,
  onOpenSettings,
  onOpenExternal,
  onClose
}: AccountModalProps) {
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [usernameInput, setUsernameInput] = useState('')
  const [linking, setLinking] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  const [linkFeedback, setLinkFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const [openingOfficial, setOpeningOfficial] = useState(false)
  const [redetecting, setRedetecting] = useState(false)
  const [officialFeedback, setOfficialFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  )
  const [launchFailed, setLaunchFailed] = useState(false)

  useEffect(() => {
    setAvatarFailed(false)
  }, [player?.uuid, player?.name])

  useEffect(() => {
    if (!open) return
    setLinkFeedback(null)
    setOfficialFeedback(null)
    setLaunchFailed(false)
    setUsernameInput(player?.source === 'manual' ? player.name : '')

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const avatarUrl = player
    ? `https://mc-heads.net/avatar/${encodeURIComponent(player.uuid || player.name)}/88`
    : ''

  const sourceLabel = !player
    ? copy.accountNotConnected
    : player.source === 'manual'
      ? copy.accountSourceManual
      : copy.accountSourceOfficial

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (linking) return
    playClickSound()
    setLinking(true)
    setLinkFeedback(null)
    try {
      const res = await onLinkUsername(usernameInput.trim())
      if (res.ok && res.player) {
        playSuccessSound()
        setUsernameInput(res.player.name)
        setLinkFeedback({ ok: true, text: `${copy.accountLinkedOk} (${res.player.name})` })
      } else {
        setLinkFeedback({ ok: false, text: res.error || 'Error' })
      }
    } catch (err) {
      setLinkFeedback({ ok: false, text: (err as Error).message || 'Error' })
    } finally {
      setLinking(false)
    }
  }

  const handleUnlink = async () => {
    if (unlinking) return
    playClickSound()
    setUnlinking(true)
    setLinkFeedback(null)
    try {
      await onUnlinkManual()
      setUsernameInput('')
    } finally {
      setUnlinking(false)
    }
  }

  const handleOpenOfficial = async () => {
    if (openingOfficial) return
    playClickSound()
    setOpeningOfficial(true)
    setOfficialFeedback(null)
    setLaunchFailed(false)
    try {
      const res = await onOpenOfficialLauncher()
      if (res.launched) {
        setOfficialFeedback({ ok: true, text: copy.accountOpenedOfficial })
      } else {
        setLaunchFailed(true)
        setOfficialFeedback({
          ok: false,
          text: res.error || copy.accountLauncherMissing
        })
      }
    } catch (err) {
      setLaunchFailed(true)
      setOfficialFeedback({ ok: false, text: (err as Error).message || 'Error' })
    } finally {
      setOpeningOfficial(false)
    }
  }

  const handleRedetect = async () => {
    if (redetecting) return
    playClickSound()
    setRedetecting(true)
    setOfficialFeedback(null)
    try {
      const res = await onRedetectOfficial()
      if (res.found && res.player) {
        playSuccessSound()
        setOfficialFeedback({
          ok: true,
          text: `${copy.accountRedetectFound}: ${res.player.name}`
        })
      } else {
        setOfficialFeedback({ ok: false, text: copy.accountRedetectNotFound })
      }
    } catch (err) {
      setOfficialFeedback({ ok: false, text: (err as Error).message || 'Error' })
    } finally {
      setRedetecting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="surface-1 hairline-strong w-full max-w-lg rounded-[8px]"
      >
        {/* Header */}
        <div className="hairline-b flex items-start justify-between gap-4 px-6 py-4">
          <div>
            <h2
              id="account-modal-title"
              className="font-display ink-1 text-base font-medium tracking-[-0.01em]"
            >
              {copy.accountTitle}
            </h2>
            <p className="ink-3 mt-0.5 text-xs">{copy.accountSubtitle}</p>
          </div>
          <button
            type="button"
            aria-label={copy.accountClose}
            onClick={() => {
              playClickSound()
              onClose()
            }}
            className="focus-ring ink-3 rounded-[4px] p-1 transition-colors hover:text-[var(--ink-1)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {/* Active Player Status Row */}
          <div className="surface-0 hairline flex items-center justify-between gap-4 rounded-[6px] p-3.5">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="surface-2 hairline flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[4px]">
                {player && !avatarFailed ? (
                  <img
                    src={avatarUrl}
                    alt={player.name}
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="ink-3 h-5 w-5" strokeWidth={1.5} />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-display ink-1 truncate text-sm font-medium">
                  {player ? player.name : copy.accountNotConnected}
                </p>
                <p className="font-mono-num ink-3 mt-0.5 truncate text-[11px]">
                  {player?.uuid || '—'}
                </p>
              </div>
            </div>

            <span
              className={`font-mono-num shrink-0 rounded-[4px] px-2 py-1 text-[10px] font-medium ${
                player
                  ? player.source === 'manual'
                    ? 'hairline ink-accent surface-1'
                    : 'hairline ink-ok surface-1'
                  : 'hairline ink-3 surface-1'
              }`}
            >
              {sourceLabel}
            </span>
          </div>

          {/* Short plain explanation */}
          <p className="ink-2 text-xs leading-relaxed">{copy.accountHowItWorks}</p>

          {/* Section 1: Manual Official Minecraft IGN */}
          <form onSubmit={(e) => void handleSubmit(e)} className="hairline-t space-y-2.5 pt-4">
            <label htmlFor="mc-ign-input" className="ink-1 block text-xs font-medium">
              {copy.accountLinkLabel}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="mc-ign-input"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder={copy.accountLinkPlaceholder}
                maxLength={16}
                autoComplete="off"
                spellCheck={false}
                className="hairline surface-0 font-mono-num ink-1 focus-ring h-9 min-w-0 flex-1 rounded-[4px] px-3 text-xs placeholder:text-[var(--ink-3)]"
              />
              <button
                type="submit"
                disabled={linking || usernameInput.trim().length === 0}
                className="btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              >
                {linking && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
                <span>{linking ? copy.accountLinking : copy.accountLinkBtn}</span>
              </button>
              {player?.source === 'manual' && (
                <button
                  type="button"
                  disabled={unlinking}
                  title={copy.accountUnlinkBtn}
                  onClick={() => void handleUnlink()}
                  className="btn-quiet inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[4px] px-3 text-xs disabled:opacity-45"
                >
                  <Unlink className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{copy.accountUnlinkBtn}</span>
                </button>
              )}
            </div>
            {linkFeedback && (
              <p className={`text-xs ${linkFeedback.ok ? 'ink-ok' : 'ink-err'}`}>
                {linkFeedback.text}
              </p>
            )}
          </form>

          {/* Section 2: Official Minecraft Launcher / Microsoft Sign-In */}
          <div className="hairline-t space-y-3 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="ink-1 text-xs font-medium">{copy.accountOfficialSection}</span>
              <span className="inline-flex items-center gap-1.5 text-[11px]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    launcherDetected ? 'bg-ok' : 'bg-warn'
                  }`}
                />
                <span className={launcherDetected ? 'ink-ok' : 'ink-warn'}>
                  {launcherDetected ? copy.accountLauncherReady : copy.accountLauncherMissing}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={openingOfficial}
                onClick={() => void handleOpenOfficial()}
                className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-medium disabled:opacity-45"
              >
                {openingOfficial ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                )}
                <span>
                  {openingOfficial ? copy.accountOpeningOfficial : copy.accountOpenOfficial}
                </span>
              </button>

              <button
                type="button"
                disabled={redetecting}
                onClick={() => void handleRedetect()}
                className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-medium disabled:opacity-45"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${redetecting ? 'animate-spin' : ''}`}
                  strokeWidth={1.5}
                />
                <span>
                  {redetecting ? copy.accountRedetecting : copy.accountRedetectOfficial}
                </span>
              </button>
            </div>

            {officialFeedback && (
              <p className={`text-xs leading-relaxed ${officialFeedback.ok ? 'ink-ok' : 'ink-err'}`}>
                {officialFeedback.text}
              </p>
            )}

            {(!launcherDetected || launchFailed) && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound()
                    onOpenExternal(OFFICIAL_DOWNLOAD_URL)
                  }}
                  className="focus-ring ink-accent inline-flex items-center gap-1 rounded-[2px] text-xs font-medium hover:opacity-80"
                >
                  <span>{copy.accountDownloadOfficial}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound()
                    onClose()
                    onOpenSettings()
                  }}
                  className="focus-ring ink-2 rounded-[2px] text-xs underline underline-offset-4 hover:text-[var(--ink-1)]"
                >
                  {copy.accountOpenSettings}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="hairline-t flex justify-end px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              playClickSound()
              onClose()
            }}
            className="btn-quiet h-8 rounded-[4px] px-3.5 text-xs font-medium"
          >
            {copy.accountClose}
          </button>
        </div>
      </div>
    </div>
  )
}
