import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  FolderOpen,
  RefreshCw,
  Wrench
} from 'lucide-react'
import { useState } from 'react'
import type { LauncherSettings, PathValidationStatus, UpdateStatus } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound } from '../lib/ui-sound'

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

function PathIndicator({ ok, title }: { ok: boolean; title: string }) {
  return (
    <span title={title} className="inline-flex shrink-0 items-center">
      {ok ? (
        <CheckCircle2 className="ink-ok h-4 w-4" strokeWidth={1.5} />
      ) : (
        <AlertCircle className="ink-err h-4 w-4" strokeWidth={1.5} />
      )}
    </span>
  )
}

function FlatToggle({
  checked,
  label,
  onToggle
}: {
  checked: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`focus-ring relative h-5 w-9 shrink-0 rounded-[3px] transition-colors ${
        checked ? 'bg-accent' : 'surface-2 hairline'
      }`}
    >
      <span
        style={{
          position: 'absolute',
          top: '3px',
          left: '3px',
          width: '12px',
          height: '12px',
          borderRadius: '2px',
          backgroundColor: checked ? 'var(--accent-ink)' : 'var(--ink-2)',
          transform: checked ? 'translateX(16px)' : 'translateX(0px)',
          transition: 'transform 140ms var(--ease), background-color 140ms var(--ease)'
        }}
      />
    </button>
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

  const span = Math.max(1, maxSliderGb - minGb)
  const greenEndPct = Math.min(100, Math.max(15, ((recommendedRamGb + 1 - minGb) / span) * 100))
  const yellowEndPct = Math.min(100, Math.max(greenEndPct + 8, ((totalGb * 0.72 - minGb) / span) * 100))
  const sliderBg = `linear-gradient(90deg, var(--ok) 0%, var(--ok) ${greenEndPct}%, var(--warn) ${greenEndPct}%, var(--warn) ${yellowEndPct}%, var(--err) ${yellowEndPct}%, var(--err) 100%)`

  const ramZone =
    currentRamGb <= recommendedRamGb + 1
      ? { text: copy.ramGood, cls: 'ink-ok' }
      : currentRamGb <= Math.ceil(totalGb * 0.72)
        ? { text: copy.ramHigh, cls: 'ink-warn' }
        : { text: copy.ramRisk, cls: 'ink-err' }

  const quickChips = [4, 6, 8, 12].filter((gb) => gb >= minGb && gb <= maxSliderGb)
  const ticks = Array.from({ length: maxSliderGb - minGb + 1 }, (_, i) => minGb + i)

  const commit = async (patch: Partial<LauncherSettings>) => {
    await onSaveSettings({ ...settings, ...patch })
    setSavedToast(true)
    window.setTimeout(() => setSavedToast(false), 1200)
  }

  return (
    <section className="studio-scroll surface-0 flex-1 overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-5xl">
        <div className="hairline-b flex items-end justify-between pb-5">
          <div>
            <h1 className="font-display ink-1 text-[32px] leading-tight font-medium tracking-[-0.02em]">
              {copy.settingsTitle}
            </h1>
            <p className="ink-3 mt-1 text-xs">{copy.settingsSubtitle}</p>
          </div>
          {savedToast && (
            <span className="font-mono-num ink-accent text-xs">{copy.saved}</span>
          )}
        </div>

        {/* 2-Column Architectural Spec Sheet */}
        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left Column: RAM & Preferences */}
          <div className="md:hairline-r space-y-8 py-8 md:pr-8">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <h2 className="font-display ink-1 text-sm font-medium">{copy.ramTitle}</h2>
                  <p className={`mt-0.5 text-[11px] ${ramZone.cls}`}>{ramZone.text}</p>
                </div>
                <span className="font-mono-num ink-1 text-2xl font-medium">
                  {currentRamGb} GB
                </span>
              </div>

              <div>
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
                <div className="mt-2 flex justify-between">
                  {ticks.map((gb) => (
                    <span
                      key={gb}
                      className={`font-mono-num text-[10px] ${
                        gb === currentRamGb ? 'ink-1 font-medium' : 'ink-3'
                      }`}
                    >
                      {gb}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound()
                    void commit({ ramGb: 'auto' })
                  }}
                  className={`focus-ring rounded-[4px] px-2.5 py-1 text-xs transition-colors ${
                    settings.ramGb === 'auto' ? 'bg-accent font-medium' : 'btn-quiet'
                  }`}
                >
                  Auto ({recommendedRamGb})
                </button>
                {quickChips.map((gb) => (
                  <button
                    key={gb}
                    type="button"
                    onClick={() => {
                      playClickSound()
                      void commit({ ramGb: gb })
                    }}
                    className={`font-mono-num focus-ring rounded-[4px] px-2.5 py-1 text-xs transition-colors ${
                      settings.ramGb === gb ? 'bg-accent font-medium' : 'btn-quiet'
                    }`}
                  >
                    {gb} GB
                  </button>
                ))}
              </div>
            </div>

            <div className="hairline-t space-y-4 pt-8">
              <h2 className="font-display ink-1 text-sm font-medium">{copy.prefsTitle}</h2>

              <div className="flex items-center justify-between gap-4">
                <span className="ink-2 text-xs">{copy.closeOnLaunch}</span>
                <FlatToggle
                  checked={settings.closeOnLaunch}
                  label={copy.closeOnLaunch}
                  onToggle={() => {
                    playClickSound()
                    void commit({ closeOnLaunch: !settings.closeOnLaunch })
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="ink-2 text-xs">{copy.uiSounds}</span>
                <FlatToggle
                  checked={settings.uiSoundsEnabled}
                  label={copy.uiSounds}
                  onToggle={() => void commit({ uiSoundsEnabled: !settings.uiSoundsEnabled })}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="ink-2 text-xs">{copy.languageLabel}</span>
                <div className="hairline surface-1 inline-flex rounded-[4px] p-0.5">
                  {(['th', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        playClickSound()
                        void commit({ language: lang })
                      }}
                      className={`focus-ring rounded-[3px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        settings.language === lang ? 'bg-accent' : 'ink-3 hover:text-[var(--ink-1)]'
                      }`}
                    >
                      {lang === 'th' ? 'ไทย' : 'EN'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hairline-t flex items-center justify-between gap-4 pt-4">
                <span className="ink-2 text-xs">{copy.staffMode}</span>
                <FlatToggle
                  checked={settings.staffTestMode}
                  label={copy.staffMode}
                  onToggle={() => {
                    playClickSound()
                    void commit({ staffTestMode: !settings.staffTestMode })
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right Column: Paths, Repair, Updates, Advanced */}
          <div className="space-y-8 py-8 md:pl-8">
            <div className="space-y-4">
              <h2 className="font-display ink-1 text-sm font-medium">{copy.pathsTitle}</h2>

              <div className="space-y-1.5">
                <span className="ink-3 text-[11px]">{copy.pathGame}</span>
                <div className="flex items-center gap-2">
                  <div className="hairline surface-1 flex min-w-0 flex-1 items-center gap-2 rounded-[4px] px-3 py-2">
                    <PathIndicator
                      ok={pathValidation?.gameDirExists ?? true}
                      title={pathValidation?.gameDirExists ? copy.pathOk : copy.pathMissing}
                    />
                    <span className="font-mono-num ink-2 truncate text-[11px]">{gameDir}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound()
                      onOpenGameFolder()
                    }}
                    className="btn-quiet inline-flex h-[34px] w-[108px] shrink-0 items-center justify-center gap-1.5 rounded-[4px] text-xs"
                  >
                    <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {copy.openFolder}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="ink-3 text-[11px]">{copy.pathMc}</span>
                <div className="flex items-center gap-2">
                  <div className="hairline surface-1 flex min-w-0 flex-1 items-center gap-2 rounded-[4px] px-3 py-2">
                    <PathIndicator
                      ok={pathValidation?.minecraftDirValid ?? true}
                      title={pathValidation?.minecraftDirValid ? copy.pathOk : copy.pathMissing}
                    />
                    <span className="font-mono-num ink-2 truncate text-[11px]">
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
                    className="btn-quiet h-[34px] w-[108px] shrink-0 rounded-[4px] text-xs"
                  >
                    {copy.browse}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="ink-3 text-[11px]">{copy.pathLauncher}</span>
                <div className="flex items-center gap-2">
                  <div className="hairline surface-1 flex min-w-0 flex-1 items-center gap-2 rounded-[4px] px-3 py-2">
                    <PathIndicator
                      ok={pathValidation?.launcherValid ?? true}
                      title={pathValidation?.launcherDetail || copy.pathMissing}
                    />
                    <span className="font-mono-num ink-2 truncate text-[11px]">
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
                    className="btn-quiet h-[34px] w-[108px] shrink-0 rounded-[4px] text-xs"
                  >
                    {copy.pickFile}
                  </button>
                </div>
              </div>
            </div>

            <div className="hairline-t space-y-3 pt-8">
              <h2 className="font-display ink-1 text-sm font-medium">{copy.repairTitle}</h2>
              <label className="ink-2 flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={resetSeedConfigs}
                  onChange={(e) => setResetSeedConfigs(e.target.checked)}
                  className="focus-ring h-3.5 w-3.5 accent-[var(--accent)]"
                />
                <span>{copy.resetSeed}</span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  playClickSound()
                  onRepair(resetSeedConfigs)
                }}
                className="btn-quiet inline-flex h-9 items-center gap-2 rounded-[4px] px-3.5 text-xs font-medium disabled:opacity-40"
              >
                <Wrench className="h-3.5 w-3.5" strokeWidth={1.5} />
                {copy.startRepair}
              </button>
            </div>

            <div className="hairline-t flex items-center justify-between gap-4 pt-8">
              <div>
                <p className="font-mono-num ink-1 text-xs font-medium">Launcher v{appVersion}</p>
                <p className="ink-3 mt-0.5 text-[11px]">
                  {updateStatus?.error
                    ? updateStatus.error
                    : updateStatus?.downloading
                      ? `Downloading v${updateStatus.latestVersion} (${updateStatus.progressPercent}%)`
                      : updateStatus?.available
                        ? `Available: v${updateStatus.latestVersion}`
                        : updateStatus?.checked
                          ? 'Up to date'
                          : platform === 'darwin'
                            ? 'GitHub Releases (.dmg)'
                            : 'Auto-update via GitHub Releases'}
                </p>
              </div>

              {updateStatus?.available && updateStatus.downloaded && updateStatus.canAutoInstall ? (
                <button
                  type="button"
                  onClick={onInstallUpdate}
                  className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-medium"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {copy.restartUpdate}
                </button>
              ) : updateStatus?.available && updateStatus.downloadUrl ? (
                <button
                  type="button"
                  onClick={() => onOpenExternal(updateStatus.downloadUrl)}
                  className="btn-primary inline-flex h-9 items-center gap-1 rounded-[4px] px-3.5 text-xs font-medium"
                >
                  {copy.downloadDmg}
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(updateStatus?.downloading)}
                  onClick={() => {
                    playClickSound()
                    onCheckUpdate()
                  }}
                  className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-medium disabled:opacity-45"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${updateStatus?.downloading ? 'animate-spin' : ''}`}
                    strokeWidth={1.5}
                  />
                  {copy.checkUpdate}
                </button>
              )}
            </div>

            <div className="hairline-t pt-4">
              <button
                type="button"
                onClick={() => {
                  playClickSound()
                  setAdvancedOpen((v) => !v)
                }}
                className="focus-ring ink-2 flex w-full items-center justify-between rounded-[4px] py-2 text-xs font-medium hover:text-[var(--ink-1)]"
              >
                <span>{copy.advancedTitle}</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
                  strokeWidth={1.5}
                />
              </button>

              {advancedOpen && (
                <div className="space-y-2 pt-2">
                  <p className="ink-3 text-[11px]">{copy.advancedHint}</p>
                  <textarea
                    rows={2}
                    value={settings.customJvmArgs}
                    onChange={(e) => void commit({ customJvmArgs: e.target.value })}
                    placeholder="-Xmx6G -Xms2G -XX:+UseG1GC"
                    className="hairline surface-1 font-mono-num ink-1 focus-ring w-full rounded-[4px] px-3 py-2 text-xs placeholder:text-[var(--ink-3)]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
