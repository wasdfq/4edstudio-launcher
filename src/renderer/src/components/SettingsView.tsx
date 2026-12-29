import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Shield,
  Sliders,
  Volume2,
  Wrench
} from 'lucide-react'
import { useState } from 'react'
import type { LauncherSettings, PathValidationStatus, UpdateStatus } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'

interface SettingsViewProps {
  appVersion: string
  platform: string
  totalSystemBytes: number
  recommendedRamGb: number
  settings: LauncherSettings
  gameDir: string
  minecraftDir: string
  pathValidation: PathValidationStatus | null
  updateStatus: UpdateStatus | null
  busy: boolean
  copy: UiCopy
  onSaveSettings: (next: LauncherSettings) => Promise<void>
  onPickDirectory: (title: string) => Promise<string | null>
  onPickFile: (title: string) => Promise<string | null>
  onOpenGameFolder: () => void
  onRepair: (resetSeedConfigs: boolean) => void
  onCheckUpdate: () => void
  onInstallUpdate: () => void
  onOpenExternal: (url: string) => void
}

function PathStatusBadge({ ok, title }: { ok: boolean; title: string }) {
  return (
    <span title={title} className="inline-flex shrink-0 items-center">
      {ok ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
      ) : (
        <AlertCircle className="h-4 w-4 text-rose-400" />
      )}
    </span>
  )
}

export function SettingsView({
  appVersion,
  platform,
  totalSystemBytes,
  recommendedRamGb,
  settings,
  gameDir,
  minecraftDir,
  pathValidation,
  updateStatus,
  busy,
  copy,
  onSaveSettings,
  onPickDirectory,
  onPickFile,
  onOpenGameFolder,
  onRepair,
  onCheckUpdate,
  onInstallUpdate,
  onOpenExternal
}: SettingsViewProps) {
  const [resetSeedConfigs, setResetSeedConfigs] = useState(false)
  const [savedToast, setSavedToast] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  const totalGb = Math.max(4, Math.floor(totalSystemBytes / 1024 ** 3))
  const minGb = 2
  const maxSliderGb = Math.max(2, Math.min(16, totalGb - 2))
  const currentRamGb = Math.max(
    minGb,
    Math.min(maxSliderGb, settings.ramGb === 'auto' ? recommendedRamGb : settings.ramGb)
  )

  // Color-zone stops for RAM slider (Green = recommended, Yellow = high, Red = risky)
  const span = Math.max(1, maxSliderGb - minGb)
  const greenEndPct = Math.min(100, Math.max(15, ((recommendedRamGb + 1 - minGb) / span) * 100))
  const yellowEndPct = Math.min(100, Math.max(greenEndPct + 8, ((totalGb * 0.72 - minGb) / span) * 100))
  const sliderBg = `linear-gradient(90deg, #34d399 0%, #34d399 ${greenEndPct}%, #fbbf24 ${greenEndPct}%, #fbbf24 ${yellowEndPct}%, #f87171 ${yellowEndPct}%, #f87171 100%)`

  const ramZoneLabel =
    currentRamGb <= recommendedRamGb + 1
      ? { text: copy.ramGood, cls: 'text-emerald-400 bg-emerald-400/12' }
      : currentRamGb <= Math.ceil(totalGb * 0.72)
        ? { text: copy.ramHigh, cls: 'text-amber-300 bg-amber-400/12' }
        : { text: copy.ramRisk, cls: 'text-rose-400 bg-rose-400/12' }

  const quickRamChips = [4, 6, 8, 12].filter((gb) => gb >= minGb && gb <= maxSliderGb)
  const tickValues = Array.from({ length: maxSliderGb - minGb + 1 }, (_, i) => minGb + i)

  const commit = async (patch: Partial<LauncherSettings>) => {
    const next = { ...settings, ...patch }
    await onSaveSettings(next)
    setSavedToast(true)
    window.setTimeout(() => setSavedToast(false), 1400)
  }

  return (
    <section className="studio-scroll flex-1 overflow-y-auto bg-transparent px-9 py-7">
      <div className="mx-auto max-w-4xl space-y-5 pb-6">
        <div className="flex items-end justify-between pb-1">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-[-0.02em] text-[#F6F4FA]">
              {copy.settingsTitle}
            </h1>
            <p className="mt-1 text-xs text-[#9892A6]">{copy.settingsSubtitle}</p>
          </div>
          {savedToast && (
            <span className="rounded-full bg-[#F28DCB]/15 px-3 py-1 text-xs font-semibold text-[#F28DCB]">
              {copy.saved}
            </span>
          )}
        </div>

        {/* RAM Card */}
        <div className="studio-glass rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F28DCB]/14 text-[#F28DCB]">
                <HardDrive className="h-4 w-4" />
              </div>
              <h2 className="font-display text-base font-semibold text-[#F6F4FA]">
                {copy.ramTitle}
              </h2>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${ramZoneLabel.cls}`}>
                {ramZoneLabel.text}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-numeric text-lg font-bold text-[#F28DCB]">
                {currentRamGb} GB
              </span>
              {settings.ramGb === 'auto' && (
                <span className="text-xs text-[#9892A6]">(Auto)</span>
              )}
            </div>
          </div>

          <div className="mt-5">
            <input
              type="range"
              min={minGb}
              max={maxSliderGb}
              step={1}
              value={currentRamGb}
              onChange={(e) => void commit({ ramGb: Number(e.target.value) })}
              className="studio-range w-full"
              style={{ background: sliderBg }}
            />
            <div className="mt-2 flex justify-between px-0.5">
              {tickValues.map((gb) => (
                <span
                  key={gb}
                  className={`font-numeric text-[10px] ${
                    gb === currentRamGb ? 'font-bold text-[#F6F4FA]' : 'text-[#6F6A80]'
                  }`}
                >
                  {gb}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playClickSound()
                  void commit({ ramGb: 'auto' })
                }}
                className={`h-8 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  settings.ramGb === 'auto'
                    ? 'border-[#F28DCB] bg-[#F28DCB]/18 text-[#F28DCB]'
                    : 'border-white/10 bg-white/5 text-[#C8C0D6] hover:border-white/25'
                }`}
              >
                Auto ({recommendedRamGb} GB)
              </button>
              {quickRamChips.map((gb) => (
                <button
                  key={gb}
                  type="button"
                  onClick={() => {
                    playClickSound()
                    void commit({ ramGb: gb })
                  }}
                  className={`font-numeric h-8 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    settings.ramGb === gb
                      ? 'border-[#F28DCB] bg-[#F28DCB]/18 text-[#F28DCB]'
                      : 'border-white/10 bg-white/5 text-[#C8C0D6] hover:border-white/25'
                  }`}
                >
                  {gb} GB
                </button>
              ))}
            </div>
            <span className="font-numeric text-[11px] text-[#898299]">
              System RAM: {totalGb} GB
            </span>
          </div>
        </div>

        {/* Paths Card */}
        <div className="studio-glass space-y-4 rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#F6F4FA]">{copy.pathsTitle}</h2>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9892A6]">{copy.pathGame}</label>
            <div className="flex items-center gap-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/8 bg-[#0B0A0F]/65 px-3.5 py-2.5">
                <PathStatusBadge
                  ok={pathValidation?.gameDirExists ?? true}
                  title={pathValidation?.gameDirExists ? copy.pathOk : copy.pathMissing}
                />
                <span className="truncate font-numeric text-xs text-[#D5CFE0]">{gameDir}</span>
              </div>
              <button
                type="button"
                onMouseEnter={playHoverSound}
                onClick={() => {
                  playClickSound()
                  onOpenGameFolder()
                }}
                className="inline-flex h-10 w-[120px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-[#F6F4FA] hover:border-[#F28DCB]/60"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {copy.openFolder}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9892A6]">{copy.pathMc}</label>
            <div className="flex items-center gap-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/8 bg-[#0B0A0F]/65 px-3.5 py-2.5">
                <PathStatusBadge
                  ok={pathValidation?.minecraftDirValid ?? true}
                  title={pathValidation?.minecraftDirValid ? copy.pathOk : copy.pathMissing}
                />
                <span className="truncate font-numeric text-xs text-[#D5CFE0]">
                  {settings.customMinecraftDir || minecraftDir}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  playClickSound()
                  const chosen = await onPickDirectory(copy.pathMc)
                  if (chosen) await commit({ customMinecraftDir: chosen })
                }}
                className="inline-flex h-10 w-[120px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-[#F6F4FA] hover:border-[#F28DCB]/60"
              >
                {copy.browse}
              </button>
              {settings.customMinecraftDir && (
                <button
                  type="button"
                  onClick={() => void commit({ customMinecraftDir: '' })}
                  className="h-10 shrink-0 rounded-xl border border-white/10 px-3 text-xs text-[#9892A6] hover:text-[#F6F4FA]"
                >
                  {copy.reset}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9892A6]">{copy.pathLauncher}</label>
            <div className="flex items-center gap-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/8 bg-[#0B0A0F]/65 px-3.5 py-2.5">
                <PathStatusBadge
                  ok={pathValidation?.launcherValid ?? true}
                  title={pathValidation?.launcherDetail || copy.pathMissing}
                />
                <span className="truncate font-numeric text-xs text-[#D5CFE0]">
                  {settings.customLauncherPath || pathValidation?.launcherDetail || 'Auto'}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  playClickSound()
                  const chosen = await onPickFile(copy.pathLauncher)
                  if (chosen) await commit({ customLauncherPath: chosen })
                }}
                className="inline-flex h-10 w-[120px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-[#F6F4FA] hover:border-[#F28DCB]/60"
              >
                {copy.pickFile}
              </button>
              {settings.customLauncherPath && (
                <button
                  type="button"
                  onClick={() => void commit({ customLauncherPath: '' })}
                  className="h-10 shrink-0 rounded-xl border border-white/10 px-3 text-xs text-[#9892A6] hover:text-[#F6F4FA]"
                >
                  {copy.reset}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Preferences Card */}
        <div className="studio-glass space-y-4 rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#A78BFA]/15 text-[#A78BFA]">
              <Sliders className="h-4 w-4" />
            </div>
            <h2 className="font-display text-base font-semibold text-[#F6F4FA]">{copy.prefsTitle}</h2>
          </div>

          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-sm text-[#E5E0EE]">{copy.closeOnLaunch}</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.closeOnLaunch}
              onClick={() => {
                playClickSound()
                void commit({ closeOnLaunch: !settings.closeOnLaunch })
              }}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.closeOnLaunch ? 'bg-gradient-to-r from-[#F28DCB] to-[#A78BFA]' : 'bg-white/12'
              }`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                  settings.closeOnLaunch ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-1">
            <span className="inline-flex items-center gap-2 text-sm text-[#E5E0EE]">
              <Volume2 className="h-4 w-4 text-[#9892A6]" />
              {copy.uiSounds}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.uiSoundsEnabled}
              onClick={() => {
                void commit({ uiSoundsEnabled: !settings.uiSoundsEnabled })
              }}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.uiSoundsEnabled ? 'bg-gradient-to-r from-[#F28DCB] to-[#A78BFA]' : 'bg-white/12'
              }`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                  settings.uiSoundsEnabled ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-sm text-[#E5E0EE]">{copy.languageLabel}</span>
            <div className="inline-flex rounded-xl border border-white/10 bg-[#0B0A0F]/65 p-1">
              {(['th', 'en'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    playClickSound()
                    void commit({ language: lang })
                  }}
                  className={`rounded-lg px-3.5 py-1 text-xs font-semibold transition-colors ${
                    settings.language === lang
                      ? 'bg-[#F28DCB] text-[#0B0A0F]'
                      : 'text-[#9892A6] hover:text-[#F6F4FA]'
                  }`}
                >
                  {lang === 'th' ? 'ไทย' : 'EN'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/6 pt-4">
            <span className="inline-flex items-center gap-2 text-sm text-[#C8C0D6]">
              <Shield className="h-4 w-4 text-[#9892A6]" />
              {copy.staffMode}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.staffTestMode}
              onClick={() => {
                playClickSound()
                void commit({ staffTestMode: !settings.staffTestMode })
              }}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.staffTestMode ? 'bg-gradient-to-r from-[#F28DCB] to-[#A78BFA]' : 'bg-white/12'
              }`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                  settings.staffTestMode ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Repair + Advanced Card */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="studio-glass flex flex-col justify-between space-y-4 rounded-2xl p-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Wrench className="h-4 w-4 text-[#F28DCB]" />
                <h2 className="font-display text-base font-semibold text-[#F6F4FA]">
                  {copy.repairTitle}
                </h2>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#C8C0D6]">
                <input
                  type="checkbox"
                  checked={resetSeedConfigs}
                  onChange={(e) => setResetSeedConfigs(e.target.checked)}
                  className="h-4 w-4 accent-[#F28DCB]"
                />
                <span>{copy.resetSeed}</span>
              </label>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                playClickSound()
                onRepair(resetSeedConfigs)
              }}
              className="inline-flex h-10 w-fit items-center gap-2 rounded-xl border border-[#F28DCB]/45 bg-[#F28DCB]/12 px-4 text-xs font-semibold text-[#F28DCB] transition-colors hover:bg-[#F28DCB]/20 disabled:opacity-45"
            >
              <Wrench className="h-3.5 w-3.5" />
              {copy.startRepair}
            </button>
          </div>

          {/* App Update Card */}
          <div className="studio-glass flex flex-col justify-between space-y-4 rounded-2xl p-6">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F6F4FA]">
                Launcher v{appVersion}
              </h2>
              <p className="mt-1 text-xs text-[#9892A6]">
                {updateStatus?.error
                  ? updateStatus.error
                  : updateStatus?.downloading
                    ? `Downloading v${updateStatus.latestVersion} (${updateStatus.progressPercent}%)`
                    : updateStatus?.available
                      ? `Update available: v${updateStatus.latestVersion}`
                      : updateStatus?.checked
                        ? 'Up to date'
                        : platform === 'darwin'
                          ? 'macOS DMG update check via GitHub'
                          : 'Auto-update via GitHub Releases'}
              </p>
            </div>

            {updateStatus?.available && updateStatus.downloaded && updateStatus.canAutoInstall ? (
              <button
                type="button"
                onClick={onInstallUpdate}
                className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-[#F28DCB] to-[#A78BFA] px-4 text-xs font-bold text-[#0B0A0F]"
              >
                <Download className="h-3.5 w-3.5" />
                {copy.restartUpdate}
              </button>
            ) : updateStatus?.available && updateStatus.downloadUrl ? (
              <button
                type="button"
                onClick={() => onOpenExternal(updateStatus.downloadUrl)}
                className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-[#F28DCB] to-[#A78BFA] px-4 text-xs font-bold text-[#0B0A0F]"
              >
                {copy.downloadDmg}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={Boolean(updateStatus?.downloading)}
                onClick={() => {
                  playClickSound()
                  onCheckUpdate()
                }}
                className="inline-flex h-10 w-fit items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-medium text-[#F6F4FA] hover:border-[#F28DCB]/50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${updateStatus?.downloading ? 'animate-spin' : ''}`}
                />
                {copy.checkUpdate}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Advanced Java Arguments */}
        <div className="studio-glass overflow-hidden rounded-2xl">
          <button
            type="button"
            onClick={() => {
              playClickSound()
              setAdvancedOpen((v) => !v)
            }}
            className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-[#C8C0D6] hover:text-[#F6F4FA]"
          >
            <span className="font-display">{copy.advancedTitle}</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${advancedOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {advancedOpen && (
            <div className="space-y-2 border-t border-white/6 px-6 pb-5 pt-4">
              <p className="text-xs text-[#898299]">{copy.advancedHint}</p>
              <textarea
                rows={2}
                value={settings.customJvmArgs}
                onChange={(e) => void commit({ customJvmArgs: e.target.value })}
                placeholder="-Xmx6G -Xms2G -XX:+UseG1GC ..."
                className="font-numeric w-full rounded-xl border border-white/10 bg-[#0B0A0F]/80 px-3.5 py-2.5 text-xs text-[#F6F4FA] placeholder-[#6F6A80] outline-none focus:border-[#F28DCB]/60"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
