import { Loader2, Unlink, User, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import type { DetectedPlayer, LinkUsernameResult } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playSuccessSound } from '../lib/ui-sound'

interface AccountModalProps {
  open: boolean
  player: DetectedPlayer | null
  promptMessage?: string
  copy: UiCopy
  onSaveProfile: (username: string) => Promise<LinkUsernameResult>
  onUnlinkManual: () => Promise<void>
  onClose: () => void
}

export function AccountModal({
  open,
  player,
  promptMessage,
  copy,
  onSaveProfile,
  onUnlinkManual,
  onClose
}: AccountModalProps) {
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [usernameInput, setUsernameInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setAvatarFailed(false)
  }, [player?.uuid, player?.name])

  useEffect(() => {
    if (!open) return
    setFeedback(null)
    setUsernameInput(player?.name ?? '')

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, player?.name])

  if (!open) return null

  const avatarUrl =
    player && player.source !== 'offline'
      ? `https://mc-heads.net/avatar/${encodeURIComponent(player.uuid || player.name)}/88`
      : ''

  const sourceLabel = !player
    ? copy.accountNotConnected
    : player.source === 'offline'
      ? copy.accountSourceOffline
      : player.source === 'manual'
        ? copy.accountSourceManual
        : copy.accountSourceOfficial

  const badgeTone = !player
    ? 'hairline ink-3 surface-1'
    : player.source === 'official'
      ? 'hairline ink-ok surface-1'
      : 'hairline ink-accent surface-1'

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    playClickSound()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await onSaveProfile(usernameInput.trim())
      if (res.ok && res.player) {
        playSuccessSound()
        setUsernameInput(res.player.name)
        setFeedback({ ok: true, text: `${copy.accountLinkedOk} (${res.player.name})` })
      } else {
        setFeedback({ ok: false, text: res.error || 'Error' })
      }
    } catch (err) {
      setFeedback({ ok: false, text: (err as Error).message || 'Error' })
    } finally {
      setSaving(false)
    }
  }

  const handleUnlink = async () => {
    if (unlinking) return
    playClickSound()
    setUnlinking(true)
    setFeedback(null)
    try {
      await onUnlinkManual()
      setUsernameInput('')
    } finally {
      setUnlinking(false)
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
        className="surface-1 hairline-strong w-full max-w-md rounded-[8px]"
      >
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
          {promptMessage && !player && (
            <div className="surface-0 hairline-strong flex items-center gap-2.5 rounded-[4px] px-3 py-2 text-xs">
              <span className="bg-accent h-1.5 w-1.5 shrink-0 rounded-full" />
              <span className="ink-1">{promptMessage}</span>
            </div>
          )}

          {/* Active Player Status Row */}
          <div className="surface-0 hairline flex items-center justify-between gap-4 rounded-[6px] p-3.5">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="surface-2 hairline flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[4px]">
                {player && avatarUrl && !avatarFailed ? (
                  <img
                    src={avatarUrl}
                    alt={player.name}
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : player ? (
                  <span className="font-display ink-accent text-base font-medium">
                    {player.name.slice(0, 1).toUpperCase()}
                  </span>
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
              className={`font-mono-num shrink-0 rounded-[4px] px-2 py-1 text-[10px] font-medium ${badgeTone}`}
            >
              {sourceLabel}
            </span>
          </div>

          <p className="ink-2 text-xs leading-relaxed">{copy.accountHowItWorks}</p>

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
                disabled={saving || usernameInput.trim().length === 0}
                className="btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
                <span>{saving ? copy.accountLinking : copy.accountLinkBtn}</span>
              </button>
            </div>

            {feedback && (
              <p className={`text-xs ${feedback.ok ? 'ink-ok' : 'ink-err'}`}>{feedback.text}</p>
            )}
          </form>
        </div>

        <div className="hairline-t flex items-center justify-between px-6 py-3.5">
          <div>
            {(player?.source === 'manual' || player?.source === 'offline') && (
              <button
                type="button"
                disabled={unlinking}
                onClick={() => void handleUnlink()}
                className="btn-quiet inline-flex h-8 items-center gap-1.5 rounded-[4px] px-3 text-xs disabled:opacity-45"
              >
                <Unlink className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>{copy.accountUnlinkBtn}</span>
              </button>
            )}
          </div>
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
