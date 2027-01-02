import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  FolderOpen,
  Layers,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Wrench
} from 'lucide-react'
import { useState } from 'react'
import type {
  LauncherSettings,
  PathValidationStatus,
  QuickSubFolder,
  UpdateStatus
} from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playToggleSound } from '../lib/ui-sound'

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
  onOpenGameFolder: () => void
  onOpenSubFolder?: (sub: QuickSubFolder) => void
  onClearFastBootCache?: () => Promise<boolean>
  onRepair: (resetSeedConfigs: boolean) => void
  onCheckUpdate: () => void
  onInstallUpdate: () => void
  onOpenExternal: (url: string) => void
}

type SettingsSection = 'perf' | 'paths' | 'system' | 'app'

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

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

function ToggleSwitch({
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
      className={`focus-ring relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 ${
        checked ? 'bg-accent' : 'surface-2 hairline-strong'
      }`}
    >
      <span
        className={`h-4 w-4 rounded-full transition-transform duration-150 ${
          checked
            ? 'surface-0 translate-x-4'
            : 'translate-x-0 bg-[var(--ink-2)]'
        }`}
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
  onOpenGameFolder,
  onOpenSubFolder,
  onClearFastBootCache,
  onRepair,
  onCheckUpdate,
  onInstallUpdate,
  onOpenExternal
}: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>('perf')
  const [resetSeedConfigs, setResetSeedConfigs] = useState(false)
  const [savedToast, setSavedToast] = useState(false)
  const [cacheCleared, setCacheCleared] = useState(false)

  const totalGb = Math.max(4, Math.floor(totalSystemBytes / 1024 ** 3))
  const minGb = 2
  const maxSliderGb = Math.max(2, Math.min(16, totalGb - 2))
  const currentRamGb = Math.max(
    minGb,
    Math.min(maxSliderGb, settings.ramGb === 'auto' ? recommendedRamGb : settings.ramGb)
  )

  const span = Math.max(1, maxSliderGb - minGb)
  const ramPct = Math.min(100, Math.max(0, ((currentRamGb - minGb) / span) * 100))

  const ramZone =
    currentRamGb <= recommendedRamGb + 1
      ? { text: copy.ramGood, cls: 'ink-ok', barVar: 'var(--ok)' }
      : currentRamGb <= Math.ceil(totalGb * 0.72)
        ? { text: copy.ramHigh, cls: 'ink-warn', barVar: 'var(--warn)' }
        : { text: copy.ramRisk, cls: 'ink-err', barVar: 'var(--err)' }

  const ramTrackBg = `linear-gradient(90deg, ${ramZone.barVar} 0%, ${ramZone.barVar} ${ramPct}%, var(--bg-2) ${ramPct}%, var(--bg-2) 100%)`
  const bgmPct = Math.round(settings.bgmVolume * 100)
  const bgmTrackBg = `linear-gradient(90deg, var(--ink-2) 0%, var(--ink-2) ${bgmPct}%, var(--bg-2) ${bgmPct}%, var(--bg-2) 100%)`

  const isZgcActive = /UseZGC/i.test(settings.customJvmArgs)
  const quickChips = [4, 6, 8, 12].filter((gb) => gb >= minGb && gb <= maxSliderGb)

  const commit = async (patch: Partial<LauncherSettings>) => {
    await onSaveSettings({ ...settings, ...patch })
    setSavedToast(true)
    window.setTimeout(() => setSavedToast(false), 1200)
  }

  const handleSelectGc = async (engine: 'g1gc' | 'zgc') => {
    playClickSound()
    if (engine === 'g1gc') {
      await commit({ customJvmArgs: '' })
    } else {
      await commit({ customJvmArgs: `-Xmx${currentRamGb}G -Xms2G -XX:+UseZGC -XX:+ZGenerational` })
    }
  }

  const handleClearCache = async () => {
    if (!onClearFastBootCache) return
    playClickSound()
    const ok = await onClearFastBootCache()
    if (ok) {
      setCacheCleared(true)
      window.setTimeout(() => setCacheCleared(false), 2600)
    }
  }

  const sections: Array<{
    id: SettingsSection
    title: string
    icon: typeof Cpu
  }> = [
    { id: 'perf', title: copy.sectionPerf, icon: Cpu },
    { id: 'paths', title: copy.sectionFolders, icon: FolderOpen },
    { id: 'system', title: copy.sectionSystem, icon: Wrench },
    { id: 'app', title: copy.sectionApp, icon: Sliders }
  ]

  const quickFolders: Array<{
    id: QuickSubFolder
    label: string
    sub: string
    icon: typeof FolderOpen
  }> = [
    { id: 'game', label: copy.folderGameLabel, sub: copy.folderGameSub, icon: FolderOpen },
    { id: 'shaderpacks', label: copy.folderShaderLabel, sub: copy.folderShaderSub, icon: Sparkles },
    {
      id: 'resourcepacks',
      label: copy.folderResourceLabel,
      sub: copy.folderResourceSub,
      icon: Layers
    },
    { id: 'logs', label: copy.folderLogsLabel, sub: copy.folderLogsSub, icon: FileText }
  ]

  const activeJvmDisplay =
    settings.customJvmArgs.trim() || `-Xmx${currentRamGb}G -Xms2G -XX:+UseG1GC`
  const jvmModeLabel = settings.customJvmArgs.trim()
    ? isZgcActive
      ? 'ZGC'
      : 'Custom'
    : 'Auto G1GC'

  return (
    <section className="surface-0 flex min-h-0 flex-1 overflow-hidden">
      <aside className="hairline-r surface-0 flex w-[216px] shrink-0 flex-col justify-between p-4">
        <div className="space-y-1">
          <p className="ink-3 px-2.5 pb-2 text-xs font-medium">{copy.settingsTitle}</p>
          {sections.map((s) => {
            const Icon = s.icon
            const active = section === s.id
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  playClickSound()
                  setSection(s.id)
                }}
                className={`focus-ring relative flex h-9 w-full items-center gap-2.5 rounded-[6px] px-2.5 text-left text-[13px] transition-colors duration-150 ${
                  active
                    ? 'surface-1 ink-1 font-medium'
                    : 'ink-3 hover:bg-[var(--bg-1)] hover:text-[var(--ink-1)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-nav-rule"
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="bg-accent absolute top-1.5 bottom-1.5 left-0 w-[2px] rounded-full"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'ink-2' : 'ink-3'}`}
                  strokeWidth={1.5}
                />
                <span className="truncate">{s.title}</span>
              </button>
            )
          })}
        </div>

        <div className="hairline-t flex items-center justify-between px-2.5 pt-3">
          <span className="font-mono-num ink-3 text-[11px]">Launcher v{appVersion}</span>
          <AnimatePresence>
            {savedToast && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="ink-2 text-[11px]"
              >
                {copy.saved}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </aside>

      <div className="studio-scroll flex-1 overflow-y-auto px-8 py-7">
        <div className="max-w-[680px]">
          <AnimatePresence mode="wait">
            {section === 'perf' && (
              <motion.div
                key="perf"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                <header className="hairline-b pb-5">
                  <h2 className="font-display ink-1 text-[18px] font-medium">
                    {copy.sectionPerf}
                  </h2>
                  <p className="ink-3 mt-1 text-[13px]">{copy.sectionPerfSub}</p>
                </header>

                <div className="divide-y divide-[var(--line)]">
                  <div className="space-y-4 py-5">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="ink-1 text-[13px] font-medium">{copy.ramTitle}</p>
                        <p className={`mt-0.5 text-xs ${ramZone.cls}`}>{ramZone.text}</p>
                      </div>
                      <div className="font-mono-num flex items-baseline gap-1.5">
                        <span className="ink-1 text-[28px] leading-none font-medium">
                          {currentRamGb} GB
                        </span>
                        <span className="ink-3 text-xs">/ {totalGb} GB</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <input
                        type="range"
                        min={minGb}
                        max={maxSliderGb}
                        step={1}
                        value={currentRamGb}
                        aria-label={copy.ramTitle}
                        onChange={(e) => void commit({ ramGb: Number(e.target.value) })}
                        className="studio-range w-full"
                        style={{ background: ramTrackBg }}
                      />
                      <div className="font-mono-num ink-3 flex items-center justify-between text-[11px]">
                        <span>{minGb} GB</span>
                        <span>Auto {recommendedRamGb} GB</span>
                        <span>{maxSliderGb} GB</span>
                      </div>
                    </div>

                    <div className="surface-1 hairline inline-flex flex-wrap items-center gap-0.5 rounded-[8px] p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound()
                          void commit({ ramGb: 'auto' })
                        }}
                        className={`focus-ring h-7 rounded-[6px] px-3 text-xs transition-colors duration-150 ${
                          settings.ramGb === 'auto'
                            ? 'surface-2 ink-1 hairline-strong font-medium'
                            : 'ink-3 border border-transparent hover:text-[var(--ink-1)]'
                        }`}
                      >
                        Auto ({recommendedRamGb} GB)
                      </button>
                      {quickChips.map((gb) => (
                        <button
                          key={gb}
                          type="button"
                          onClick={() => {
                            playClickSound()
                            void commit({ ramGb: gb })
                          }}
                          className={`font-mono-num focus-ring h-7 rounded-[6px] px-3 text-xs transition-colors duration-150 ${
                            settings.ramGb === gb
                              ? 'surface-2 ink-1 hairline-strong font-medium'
                              : 'ink-3 border border-transparent hover:text-[var(--ink-1)]'
                          }`}
                        >
                          {gb} GB
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <p className="ink-1 text-[13px] font-medium">{copy.gcTitle}</p>
                      <p className="ink-3 mt-0.5 text-xs">
                        {isZgcActive ? copy.gcZgcHint : copy.gcG1Hint}
                      </p>
                    </div>
                    <div className="surface-1 hairline inline-flex shrink-0 items-center rounded-[8px] p-0.5">
                      <button
                        type="button"
                        onClick={() => void handleSelectGc('g1gc')}
                        className={`focus-ring h-7 rounded-[6px] px-3 text-xs transition-colors duration-150 ${
                          !isZgcActive
                            ? 'surface-2 ink-1 hairline-strong font-medium'
                            : 'ink-3 border border-transparent hover:text-[var(--ink-1)]'
                        }`}
                      >
                        Auto G1GC
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSelectGc('zgc')}
                        className={`focus-ring h-7 rounded-[6px] px-3 text-xs transition-colors duration-150 ${
                          isZgcActive
                            ? 'surface-2 ink-1 hairline-strong font-medium'
                            : 'ink-3 border border-transparent hover:text-[var(--ink-1)]'
                        }`}
                      >
                        ZGC (Java 21)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 py-5">
                    <div className="flex items-center justify-between gap-4">
                      <span className="ink-1 text-[13px] font-medium">{copy.advancedTitle}</span>
                      <span className="font-mono-num ink-3 text-[11px]">{jvmModeLabel}</span>
                    </div>
                    <textarea
                      rows={2}
                      value={settings.customJvmArgs}
                      onChange={(e) => void commit({ customJvmArgs: e.target.value })}
                      placeholder={activeJvmDisplay}
                      className="surface-1 hairline font-mono-num ink-1 focus-ring w-full rounded-[8px] px-3 py-2 text-xs placeholder:text-[var(--ink-3)]"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {section === 'paths' && (
              <motion.div
                key="paths"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                <header className="hairline-b pb-5">
                  <h2 className="font-display ink-1 text-[18px] font-medium">
                    {copy.sectionFolders}
                  </h2>
                  <p className="ink-3 mt-1 text-[13px]">{copy.sectionFoldersSub}</p>
                </header>

                <div className="divide-y divide-[var(--line)]">
                  {quickFolders.map((item) => {
                    const Icon = item.icon
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-4 py-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex w-5 shrink-0 items-center justify-center">
                            <Icon className="ink-3 h-4 w-4" strokeWidth={1.5} />
                          </span>
                          <div className="min-w-0">
                            <p className="ink-1 truncate text-[13px] font-medium">{item.label}</p>
                            <p className="ink-3 truncate text-xs">{item.sub}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound()
                            if (onOpenSubFolder) {
                              onOpenSubFolder(item.id)
                            } else if (item.id === 'game') {
                              onOpenGameFolder()
                            }
                          }}
                          className="btn-quiet h-8 shrink-0 rounded-[6px] px-3 text-xs"
                        >
                          {copy.openShort}
                        </button>
                      </div>
                    )
                  })}

                  <div className="space-y-2.5 py-5">
                    <p className="ink-1 text-[13px] font-medium">{copy.pathMc}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="surface-1 hairline flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[6px] px-3">
                        <PathIndicator
                          ok={pathValidation?.minecraftDirValid ?? true}
                          title={pathValidation?.minecraftDirValid ? copy.pathOk : copy.pathMissing}
                        />
                        <span className="font-mono-num ink-2 truncate text-xs">
                          {settings.customMinecraftDir || minecraftDir}
                        </span>
                      </div>
                      {settings.customMinecraftDir && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound()
                            void commit({ customMinecraftDir: '' })
                          }}
                          className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>{copy.reset}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          playClickSound()
                          const chosen = await onPickDirectory(copy.pathMc)
                          if (chosen) await commit({ customMinecraftDir: chosen })
                        }}
                        className="btn-quiet h-9 rounded-[6px] px-3.5 text-xs"
                      >
                        {copy.browse}
                      </button>
                    </div>
                    <p className="font-mono-num ink-3 truncate text-[11px]">{gameDir}</p>
                  </div>
                </div>
              </motion.div>
            )}

            {section === 'system' && (
              <motion.div
                key="system"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                <header className="hairline-b pb-5">
                  <h2 className="font-display ink-1 text-[18px] font-medium">
                    {copy.sectionSystem}
                  </h2>
                  <p className="ink-3 mt-1 text-[13px]">{copy.sectionSystemSub}</p>
                </header>

                <div className="divide-y divide-[var(--line)]">
                  <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <p className="ink-1 text-[13px] font-medium">{copy.fastBootTitle}</p>
                      <p className="ink-3 mt-0.5 text-xs">
                        {cacheCleared ? copy.fastBootCleared : copy.fastBootHint}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!onClearFastBootCache}
                      onClick={() => void handleClearCache()}
                      className="btn-quiet inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-3 text-xs"
                    >
                      {cacheCleared ? (
                        <Check className="ink-ok h-3.5 w-3.5" strokeWidth={1.5} />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                      )}
                      <span>{cacheCleared ? copy.cleared : copy.clearCache}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <p className="ink-1 text-[13px] font-medium">{copy.repairTitle}</p>
                      <label className="ink-2 mt-2 inline-flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={resetSeedConfigs}
                          onChange={(e) => setResetSeedConfigs(e.target.checked)}
                          className="focus-ring h-3.5 w-3.5 accent-[var(--accent)]"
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
                      className="btn-quiet inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-3 text-xs"
                    >
                      <Wrench className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{copy.startRepair}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono-num ink-1 text-[13px] font-medium">
                        Launcher v{appVersion}
                      </p>
                      <p className="ink-3 mt-0.5 text-xs">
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

                    {updateStatus?.available &&
                    updateStatus.downloaded &&
                    updateStatus.canAutoInstall ? (
                      <button
                        type="button"
                        onClick={onInstallUpdate}
                        className="btn-primary inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-3.5 text-xs font-medium"
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{copy.restartUpdate}</span>
                      </button>
                    ) : updateStatus?.available && updateStatus.downloadUrl ? (
                      <button
                        type="button"
                        onClick={() => onOpenExternal(updateStatus.downloadUrl)}
                        className="btn-primary inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] px-3.5 text-xs font-medium"
                      >
                        <span>{copy.downloadDmg}</span>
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
                        className="btn-quiet inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-3.5 text-xs"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${updateStatus?.downloading ? 'animate-spin' : ''}`}
                          strokeWidth={1.5}
                        />
                        <span>{copy.checkUpdate}</span>
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {section === 'app' && (
              <motion.div
                key="app"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                <header className="hairline-b pb-5">
                  <h2 className="font-display ink-1 text-[18px] font-medium">
                    {copy.sectionApp}
                  </h2>
                  <p className="ink-3 mt-1 text-[13px]">{copy.sectionAppSub}</p>
                </header>

                <div className="divide-y divide-[var(--line)]">
                  <div className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className="ink-1 text-[13px] font-medium">{copy.bgmTitle}</p>
                      <p className="ink-3 mt-0.5 text-xs">{copy.bgmHint}</p>
                    </div>
                    <ToggleSwitch
                      checked={settings.bgmEnabled}
                      label={copy.bgmTitle}
                      onToggle={() => {
                        playToggleSound(!settings.bgmEnabled)
                        void commit({ bgmEnabled: !settings.bgmEnabled })
                      }}
                    />
                  </div>

                  <div
                    className={`flex items-center justify-between gap-4 py-4 transition-opacity duration-150 ${
                      settings.bgmEnabled ? 'opacity-100' : 'opacity-50'
                    }`}
                  >
                    <p className="ink-1 text-[13px] font-medium">{copy.bgmVolumeLabel}</p>
                    <div className="flex shrink-0 items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={bgmPct}
                        aria-label={copy.bgmVolumeLabel}
                        onChange={(e) =>
                          void commit({
                            bgmVolume: Math.round(Number(e.target.value)) / 100
                          })
                        }
                        className="studio-range w-40"
                        style={{ background: bgmTrackBg }}
                      />
                      <span className="font-mono-num ink-2 w-10 text-right text-xs">
                        {bgmPct}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className="ink-1 text-[13px] font-medium">{copy.uiSounds}</p>
                      <p className="ink-3 mt-0.5 text-xs">{copy.uiSoundsHint}</p>
                    </div>
                    <ToggleSwitch
                      checked={settings.uiSoundsEnabled}
                      label={copy.uiSounds}
                      onToggle={() => {
                        const next = !settings.uiSoundsEnabled
                        if (next) playToggleSound(true)
                        void commit({ uiSoundsEnabled: next })
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className="ink-1 text-[13px] font-medium">{copy.closeOnLaunch}</p>
                      <p className="ink-3 mt-0.5 text-xs">{copy.closeOnLaunchHint}</p>
                    </div>
                    <ToggleSwitch
                      checked={settings.closeOnLaunch}
                      label={copy.closeOnLaunch}
                      onToggle={() => {
                        playToggleSound(!settings.closeOnLaunch)
                        void commit({ closeOnLaunch: !settings.closeOnLaunch })
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 py-4">
                    <p className="ink-1 text-[13px] font-medium">{copy.languageLabel}</p>
                    <div className="surface-1 hairline inline-flex shrink-0 items-center rounded-[6px] p-0.5">
                      {(['th', 'en'] as const).map((lang) => {
                        const active = settings.language === lang
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => {
                              playClickSound()
                              void commit({ language: lang })
                            }}
                            className={`focus-ring h-7 rounded-[4px] px-3 text-xs transition-colors duration-150 ${
                              active
                                ? 'surface-2 ink-1 font-medium'
                                : 'ink-3 hover:text-[var(--ink-1)]'
                            }`}
                          >
                            {lang === 'th' ? 'ไทย' : 'EN'}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className="ink-1 text-[13px] font-medium">{copy.staffMode}</p>
                      <p className="ink-3 mt-0.5 text-xs">{copy.staffModeHint}</p>
                    </div>
                    <ToggleSwitch
                      checked={settings.staffTestMode}
                      label={copy.staffMode}
                      onToggle={() => {
                        playToggleSound(!settings.staffTestMode)
                        void commit({ staffTestMode: !settings.staffTestMode })
                      }}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
