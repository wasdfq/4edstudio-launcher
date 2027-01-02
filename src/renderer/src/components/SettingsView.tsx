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
  ShieldCheck,
  Sliders,
  Sparkles,
  Wrench,
  Zap
} from 'lucide-react'
import { useState } from 'react'
import type {
  LauncherSettings,
  PathValidationStatus,
  QuickSubFolder,
  UpdateStatus
} from '@shared/types'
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
  onOpenGameFolder: () => void
  onOpenSubFolder?: (sub: QuickSubFolder) => void
  onClearFastBootCache?: () => Promise<boolean>
  onRepair: (resetSeedConfigs: boolean) => void
  onCheckUpdate: () => void
  onInstallUpdate: () => void
  onOpenExternal: (url: string) => void
}

type SettingsSection = 'perf' | 'paths' | 'system' | 'app'

const SPRING_SOFT = { type: 'spring' as const, stiffness: 420, damping: 32 }
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

function PathIndicator({ ok, title }: { ok: boolean; title: string }) {
  return (
    <span title={title} className="inline-flex shrink-0 items-center">
      {ok ? (
        <CheckCircle2 className="ink-ok h-4 w-4" strokeWidth={1.6} />
      ) : (
        <AlertCircle className="ink-err h-4 w-4" strokeWidth={1.6} />
      )}
    </span>
  )
}

function PillToggle({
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
      className={`focus-ring relative flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
        checked ? 'bg-accent' : 'surface-2 hairline-strong'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`h-5 w-5 rounded-full ${checked ? 'ml-auto surface-0' : 'bg-[var(--ink-2)]'}`}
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
  const greenEndPct = Math.min(100, Math.max(15, ((recommendedRamGb + 1 - minGb) / span) * 100))
  const yellowEndPct = Math.min(
    100,
    Math.max(greenEndPct + 8, ((totalGb * 0.72 - minGb) / span) * 100)
  )
  const sliderBg = `linear-gradient(90deg, var(--ok) 0%, var(--ok) ${greenEndPct}%, var(--warn) ${greenEndPct}%, var(--warn) ${yellowEndPct}%, var(--err) ${yellowEndPct}%, var(--err) 100%)`

  const ramZone =
    currentRamGb <= recommendedRamGb + 1
      ? { text: copy.ramGood, cls: 'ink-ok', barVar: 'var(--ok)' }
      : currentRamGb <= Math.ceil(totalGb * 0.72)
        ? { text: copy.ramHigh, cls: 'ink-warn', barVar: 'var(--warn)' }
        : { text: copy.ramRisk, cls: 'ink-err', barVar: 'var(--err)' }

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
    sub: string
    icon: typeof Cpu
  }> = [
    {
      id: 'perf',
      title: 'Performance & RAM',
      sub: `${currentRamGb} GB ${isZgcActive ? 'ZGC' : 'G1GC'}`,
      icon: Cpu
    },
    {
      id: 'paths',
      title: 'Folders & Paths',
      sub: 'Quick shortcuts',
      icon: FolderOpen
    },
    {
      id: 'system',
      title: 'System & Repair',
      sub: `Launcher v${appVersion}`,
      icon: ShieldCheck
    },
    {
      id: 'app',
      title: 'App & Audio',
      sub: settings.language === 'th' ? 'ไทย' : 'English',
      icon: Sliders
    }
  ]

  const quickFolders: Array<{
    id: QuickSubFolder
    label: string
    sub: string
    icon: typeof FolderOpen
  }> = [
    { id: 'game', label: 'Game Folder', sub: '4Edstudio instance', icon: FolderOpen },
    { id: 'shaderpacks', label: 'Shaderpacks', sub: 'Iris shader packs', icon: Sparkles },
    { id: 'resourcepacks', label: 'Resourcepacks', sub: 'Textures and packs', icon: Layers },
    { id: 'logs', label: 'Crash & Logs', sub: 'latest.log & crashes', icon: FileText }
  ]

  const activeJvmDisplay =
    settings.customJvmArgs.trim() || `-Xmx${currentRamGb}G -Xms2G -XX:+UseG1GC`

  return (
    <section className="stage-atmosphere flex min-h-0 flex-1 gap-5 overflow-hidden p-5 sm:p-6">
      {/* Left Rounded Cockpit Rail with Spring Sliding Indicator */}
      <aside className="settings-surface flex w-[224px] shrink-0 flex-col justify-between p-3">
        <div className="space-y-1.5">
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
                className={`focus-ring relative flex w-full items-center gap-3 rounded-[10px] px-3 py-3 text-left transition-colors ${
                  active ? 'ink-1' : 'ink-3 hover:text-[var(--ink-1)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-rail-pill"
                    transition={SPRING_SOFT}
                    className="bg-accent-soft border-accent absolute inset-0 rounded-[10px] border"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${active ? 'ink-accent' : 'ink-3'}`}
                  strokeWidth={1.7}
                />
                <div className="relative z-10 min-w-0">
                  <p className="truncate text-[13px] font-semibold">{s.title}</p>
                  <p className="font-mono-num mt-0.5 truncate text-[11px] opacity-80">{s.sub}</p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="hairline-t flex items-center justify-between px-3 pt-3">
          <span className="font-mono-num ink-3 text-[11px]">Launcher v{appVersion}</span>
          <AnimatePresence>
            {savedToast && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="ink-accent font-mono-num text-[11px]"
              >
                {copy.saved}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </aside>

      {/* Right Animated Rounded Settings Panel */}
      <div className="studio-scroll flex-1 overflow-y-auto pr-1">
        <AnimatePresence mode="wait">
          {section === 'perf' && (
            <motion.div
              key="perf"
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="mx-auto max-w-3xl space-y-4"
            >
              {/* Animated 16-Block Rounded RAM Gauge */}
              <div className="settings-surface space-y-5 p-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className={`text-xs font-medium ${ramZone.cls}`}>{ramZone.text}</p>
                    <h2 className="font-display ink-1 mt-0.5 text-xl font-semibold">
                      {copy.ramTitle}
                    </h2>
                  </div>
                  <div className="font-mono-num flex items-baseline gap-1.5">
                    <motion.span
                      key={currentRamGb}
                      initial={{ opacity: 0.35, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="ink-1 text-4xl font-semibold"
                    >
                      {currentRamGb}
                    </motion.span>
                    <span className="ink-3 text-sm">/ {totalGb} GB</span>
                  </div>
                </div>

                <div className="flex gap-1.5" aria-hidden="true">
                  {Array.from({ length: 16 }, (_, i) => {
                    const gb = i + 1
                    const filled = gb <= currentRamGb
                    const blockColor =
                      gb <= recommendedRamGb + 1
                        ? 'var(--ok)'
                        : gb <= Math.ceil(totalGb * 0.72)
                          ? 'var(--warn)'
                          : 'var(--err)'
                    return (
                      <motion.div
                        key={gb}
                        animate={{
                          scaleY: filled ? 1 : 0.72,
                          opacity: filled ? 1 : 0.35
                        }}
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 28,
                          delay: filled ? i * 0.012 : 0
                        }}
                        className="h-8 flex-1 origin-bottom rounded-[5px]"
                        style={{
                          backgroundColor: filled ? blockColor : 'var(--gauge-empty)'
                        }}
                      />
                    )
                  })}
                </div>

                <input
                  type="range"
                  min={minGb}
                  max={maxSliderGb}
                  step={1}
                  value={currentRamGb}
                  aria-label={copy.ramTitle}
                  onChange={(e) => void commit({ ramGb: Number(e.target.value) })}
                  className="studio-range w-full"
                  style={{ background: sliderBg }}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      playClickSound()
                      void commit({ ramGb: 'auto' })
                    }}
                    className={`focus-ring rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      settings.ramGb === 'auto' ? 'bg-accent' : 'btn-quiet'
                    }`}
                  >
                    Auto ({recommendedRamGb} GB)
                  </motion.button>
                  {quickChips.map((gb) => (
                    <motion.button
                      key={gb}
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        playClickSound()
                        void commit({ ramGb: gb })
                      }}
                      className={`font-mono-num focus-ring rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        settings.ramGb === gb ? 'bg-accent' : 'btn-quiet'
                      }`}
                    >
                      {gb} GB
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Selectable Rounded GC Engine Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => void handleSelectGc('g1gc')}
                  className={`focus-ring space-y-2 p-5 text-left transition-colors ${
                    !isZgcActive ? 'settings-surface-active' : 'settings-surface'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display ink-1 text-sm font-semibold">Auto G1GC</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        !isZgcActive ? 'bg-accent' : 'surface-2 ink-3'
                      }`}
                    >
                      Default
                    </span>
                  </div>
                  <p className="ink-2 text-xs leading-relaxed">
                    เสถียรสุด เหมาะกับเครื่อง RAM 4 ถึง 8 GB ใช้งานได้ทุกเวอร์ชัน
                  </p>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => void handleSelectGc('zgc')}
                  className={`focus-ring space-y-2 p-5 text-left transition-colors ${
                    isZgcActive ? 'settings-surface-active' : 'settings-surface'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display ink-1 text-sm font-semibold">
                      Generational ZGC
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        isZgcActive ? 'bg-accent' : 'surface-2 ink-3'
                      }`}
                    >
                      Java 21
                    </span>
                  </div>
                  <p className="ink-2 text-xs leading-relaxed">
                    ลดอาการเฟรมสะดุดหนัก เหมาะกับ RAM 8 GB ขึ้นไปและมอดเยอะ
                  </p>
                </motion.button>
              </div>

              {/* Live JVM Arguments Editor */}
              <div className="settings-surface space-y-2 p-5">
                <div className="flex items-center justify-between">
                  <span className="ink-1 text-xs font-semibold">{copy.advancedTitle}</span>
                  <span className="font-mono-num ink-accent text-[11px]">
                    {isZgcActive ? 'ZGC preset' : 'G1GC'}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={settings.customJvmArgs}
                  onChange={(e) => void commit({ customJvmArgs: e.target.value })}
                  placeholder={activeJvmDisplay}
                  className="hairline surface-0 font-mono-num ink-1 focus-ring w-full rounded-[10px] px-3 py-2 text-xs placeholder:text-[var(--ink-3)]"
                />
              </div>
            </motion.div>
          )}

          {section === 'paths' && (
            <motion.div
              key="paths"
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="mx-auto max-w-3xl space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {quickFolders.map((item) => {
                  const Icon = item.icon
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => {
                        playClickSound()
                        if (onOpenSubFolder) {
                          onOpenSubFolder(item.id)
                        } else if (item.id === 'game') {
                          onOpenGameFolder()
                        }
                      }}
                      className="settings-surface focus-ring flex items-center gap-4 p-5 text-left transition-colors hover:border-[var(--accent)]"
                    >
                      <div className="bg-accent-soft flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px]">
                        <Icon className="ink-accent h-5 w-5" strokeWidth={1.6} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display ink-1 text-sm font-semibold">{item.label}</p>
                        <p className="ink-3 mt-0.5 text-xs">{item.sub}</p>
                      </div>
                    </motion.button>
                  )
                })}
              </div>

              <div className="settings-surface space-y-3 p-5">
                <p className="font-display ink-1 text-sm font-semibold">{copy.pathMc}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="hairline surface-0 flex min-w-0 flex-1 items-center gap-2 rounded-[10px] px-3 py-2">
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
                      className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} />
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
                    className="btn-primary h-9 rounded-[10px] px-4 text-xs font-semibold"
                  >
                    {copy.browse}
                  </button>
                </div>
                <p className="font-mono-num ink-3 truncate text-[11px]">{gameDir}</p>
              </div>
            </motion.div>
          )}

          {section === 'system' && (
            <motion.div
              key="system"
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="mx-auto max-w-3xl space-y-4"
            >
              {/* Fast-Boot Skip Cache Card */}
              <div className="settings-surface flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex items-start gap-3">
                  <div className="bg-accent-soft flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]">
                    <Zap className="ink-accent h-4 w-4" strokeWidth={1.7} />
                  </div>
                  <div>
                    <h3 className="font-display ink-1 text-sm font-semibold">
                      Fast-Boot Skip Cache
                    </h3>
                    <p className="ink-2 mt-0.5 text-xs">
                      {cacheCleared
                        ? 'ล้างแคชแล้ว รอบถัดไปจะตรวจไฟล์ใหม่ทั้งหมด'
                        : 'ข้ามการเช็กไฟล์ซ้ำเมื่อกด PLAY เพื่อให้เปิดเกมไวขึ้น'}
                    </p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  disabled={!onClearFastBootCache}
                  onClick={() => void handleClearCache()}
                  className="btn-quiet inline-flex h-9 items-center gap-1.5 rounded-[10px] px-4 text-xs font-medium"
                >
                  {cacheCleared ? (
                    <Check className="ink-ok h-3.5 w-3.5" strokeWidth={1.8} />
                  ) : (
                    <RotateCcw className="ink-accent h-3.5 w-3.5" strokeWidth={1.6} />
                  )}
                  <span>{cacheCleared ? 'Cleared' : 'Clear Cache'}</span>
                </motion.button>
              </div>

              {/* Repair Modpack Card */}
              <div className="settings-surface space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display ink-1 text-sm font-semibold">{copy.repairTitle}</h3>
                    <label className="ink-2 mt-2 flex cursor-pointer items-center gap-2 text-xs">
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
                    className="btn-quiet inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-xs font-medium"
                  >
                    <Wrench className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>{copy.startRepair}</span>
                  </button>
                </div>
              </div>

              {/* Launcher Version & Auto-Update Card */}
              <div className="settings-surface flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-mono-num ink-1 text-sm font-semibold">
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

                {updateStatus?.available && updateStatus.downloaded && updateStatus.canAutoInstall ? (
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-[10px] px-4 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>{copy.restartUpdate}</span>
                  </button>
                ) : updateStatus?.available && updateStatus.downloadUrl ? (
                  <button
                    type="button"
                    onClick={() => onOpenExternal(updateStatus.downloadUrl)}
                    className="btn-primary inline-flex h-9 items-center gap-1 rounded-[10px] px-4 text-xs font-semibold"
                  >
                    <span>{copy.downloadDmg}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(updateStatus?.downloading)}
                    onClick={() => {
                      playClickSound()
                      onCheckUpdate()
                    }}
                    className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-[10px] px-4 text-xs font-semibold"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${updateStatus?.downloading ? 'animate-spin' : ''}`}
                      strokeWidth={1.6}
                    />
                    <span>{copy.checkUpdate}</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {section === 'app' && (
            <motion.div
              key="app"
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="mx-auto max-w-3xl space-y-3"
            >
              <motion.div
                whileHover={{ y: -1 }}
                className="settings-surface flex items-center justify-between gap-4 p-5"
              >
                <div>
                  <p className="font-display ink-1 text-sm font-semibold">{copy.closeOnLaunch}</p>
                  <p className="ink-3 mt-0.5 text-xs">
                    ปิดตัว Launcher อัตโนมัติหลังเปิดเกมสำเร็จ
                  </p>
                </div>
                <PillToggle
                  checked={settings.closeOnLaunch}
                  label={copy.closeOnLaunch}
                  onToggle={() => {
                    playClickSound()
                    void commit({ closeOnLaunch: !settings.closeOnLaunch })
                  }}
                />
              </motion.div>

              <motion.div
                whileHover={{ y: -1 }}
                className="settings-surface flex items-center justify-between gap-4 p-5"
              >
                <div>
                  <p className="font-display ink-1 text-sm font-semibold">{copy.uiSounds}</p>
                  <p className="ink-3 mt-0.5 text-xs">เสียงคลิกเบาๆ เฉพาะตอนกดปุ่ม</p>
                </div>
                <PillToggle
                  checked={settings.uiSoundsEnabled}
                  label={copy.uiSounds}
                  onToggle={() => void commit({ uiSoundsEnabled: !settings.uiSoundsEnabled })}
                />
              </motion.div>

              <motion.div
                whileHover={{ y: -1 }}
                className="settings-surface flex items-center justify-between gap-4 p-5"
              >
                <div>
                  <p className="font-display ink-1 text-sm font-semibold">{copy.languageLabel}</p>
                  <p className="ink-3 mt-0.5 text-xs">สลับภาษาแสดงผลใน Launcher</p>
                </div>
                <div className="hairline surface-0 inline-flex rounded-full p-1">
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
                        className={`focus-ring relative rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                          active ? 'text-[var(--accent-ink)]' : 'ink-3 hover:text-[var(--ink-1)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="settings-lang-pill"
                            transition={SPRING_SOFT}
                            className="bg-accent absolute inset-0 rounded-full"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">{lang === 'th' ? 'ไทย' : 'EN'}</span>
                      </button>
                    )
                  })}
                </div>
              </motion.div>

              <motion.div
                whileHover={{ y: -1 }}
                className="settings-surface flex items-center justify-between gap-4 p-5"
              >
                <div>
                  <p className="font-display ink-1 text-sm font-semibold">{copy.staffMode}</p>
                  <p className="ink-3 mt-0.5 text-xs">
                    สำหรับทีมงานเข้าทดสอบเซิร์ฟเวอร์ช่วงปิดปรับปรุง
                  </p>
                </div>
                <PillToggle
                  checked={settings.staffTestMode}
                  label={copy.staffMode}
                  onToggle={() => {
                    playClickSound()
                    void commit({ staffTestMode: !settings.staffTestMode })
                  }}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
