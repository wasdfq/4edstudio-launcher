import {
  ArrowUpRight,
  Download,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Shield,
  Wrench
} from 'lucide-react'
import { useState } from 'react'
import type { LauncherSettings, UpdateStatus } from '@shared/types'

interface SettingsViewProps {
  appVersion: string
  platform: string
  totalSystemBytes: number
  recommendedRamGb: number
  settings: LauncherSettings
  gameDir: string
  minecraftDir: string
  updateStatus: UpdateStatus | null
  busy: boolean
  onSaveSettings: (next: LauncherSettings) => Promise<void>
  onPickDirectory: (title: string) => Promise<string | null>
  onPickFile: (title: string) => Promise<string | null>
  onOpenGameFolder: () => void
  onRepair: (resetSeedConfigs: boolean) => void
  onCheckUpdate: () => void
  onInstallUpdate: () => void
  onOpenExternal: (url: string) => void
}

export function SettingsView({
  appVersion,
  platform,
  totalSystemBytes,
  recommendedRamGb,
  settings,
  gameDir,
  minecraftDir,
  updateStatus,
  busy,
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

  const totalGb = Math.max(4, Math.floor(totalSystemBytes / 1024 ** 3))
  const maxSliderGb = Math.max(2, Math.min(16, totalGb - 2))
  const currentRamGb = settings.ramGb === 'auto' ? recommendedRamGb : settings.ramGb

  const commit = async (patch: Partial<LauncherSettings>) => {
    const next = { ...settings, ...patch }
    await onSaveSettings(next)
    setSavedToast(true)
    window.setTimeout(() => setSavedToast(false), 1400)
  }

  return (
    <section className="studio-scroll flex-1 overflow-y-auto bg-[#08080A] px-9 py-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex items-end justify-between border-b border-[#272733] pb-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F4F4F6]">ตั้งค่า</h1>
            <p className="mt-1 text-sm text-[#8E8E9E]">
              ปรับ RAM, ตำแหน่งโฟลเดอร์เกม และจัดการไฟล์ของ Project 4Edstudio
            </p>
          </div>
          {savedToast && (
            <span className="text-xs font-medium text-[#F29BD9]">บันทึกการตั้งค่าแล้ว</span>
          )}
        </div>

        {/* RAM allocation */}
        <div className="space-y-4 border-b border-[#22222D] pb-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <HardDrive className="h-4 w-4 text-[#F29BD9]" />
              <h2 className="text-sm font-semibold text-[#F4F4F6]">หน่วยความจำเกม (RAM)</h2>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-display text-sm font-semibold text-[#F29BD9]">
                {currentRamGb} GB
                {settings.ramGb === 'auto' && (
                  <span className="ml-1.5 font-sans text-xs font-normal text-[#8E8E9E]">
                    (Auto)
                  </span>
                )}
              </span>
              {settings.ramGb !== 'auto' && (
                <button
                  type="button"
                  onClick={() => void commit({ ramGb: 'auto' })}
                  className="rounded-md border border-[#272733] px-2 py-0.5 text-[11px] text-[#B8B8C7] hover:border-[#E34DA8] hover:text-[#F4F4F6]"
                >
                  ใช้ค่าแนะนำ
                </button>
              )}
            </div>
          </div>

          <input
            type="range"
            min={2}
            max={maxSliderGb}
            step={1}
            value={currentRamGb}
            onChange={(e) => void commit({ ramGb: Number(e.target.value) })}
            className="studio-range w-full"
          />
          <div className="flex justify-between text-xs text-[#7E7E90]">
            <span>2 GB</span>
            <span>เครื่องนี้มี RAM {totalGb} GB (แนะนำ {recommendedRamGb} GB)</span>
            <span>{maxSliderGb} GB</span>
          </div>
        </div>

        {/* Paths */}
        <div className="space-y-5 border-b border-[#22222D] pb-7">
          <h2 className="text-sm font-semibold text-[#F4F4F6]">ตำแหน่งโฟลเดอร์</h2>

          <div className="space-y-1.5">
            <label className="text-xs text-[#8E8E9E]">โฟลเดอร์เกมแยกของ 4Edstudio</label>
            <div className="flex items-center gap-2.5">
              <div className="min-w-0 flex-1 truncate rounded-lg border border-[#272733] bg-[#101015] px-3.5 py-2.5 text-xs text-[#C8C8D4]">
                {gameDir}
              </div>
              <button
                type="button"
                onClick={onOpenGameFolder}
                className="inline-flex h-9 w-[116px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#272733] bg-[#17171F] px-3 text-xs font-medium text-[#F4F4F6] hover:border-[#E34DA8]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                เปิดโฟลเดอร์
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#8E8E9E]">
              โฟลเดอร์ Minecraft หลัก (.minecraft)
            </label>
            <div className="flex items-center gap-2.5">
              <div className="min-w-0 flex-1 truncate rounded-lg border border-[#272733] bg-[#101015] px-3.5 py-2.5 text-xs text-[#C8C8D4]">
                {settings.customMinecraftDir || minecraftDir}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const chosen = await onPickDirectory('เลือกโฟลเดอร์ .minecraft')
                  if (chosen) await commit({ customMinecraftDir: chosen })
                }}
                className="inline-flex h-9 w-[116px] shrink-0 items-center justify-center rounded-lg border border-[#272733] bg-[#17171F] px-3 text-xs font-medium text-[#F4F4F6] hover:border-[#E34DA8]"
              >
                เปลี่ยน
              </button>
              {settings.customMinecraftDir && (
                <button
                  type="button"
                  onClick={() => void commit({ customMinecraftDir: '' })}
                  className="h-9 shrink-0 rounded-lg border border-[#272733] px-3 text-xs text-[#8E8E9E] hover:text-[#F4F4F6]"
                >
                  รีเซ็ต
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#8E8E9E]">
              ตำแหน่งโปรแกรม Minecraft Launcher ของแท้ (เว้นว่างให้ระบบหาเองได้)
            </label>
            <div className="flex items-center gap-2.5">
              <div className="min-w-0 flex-1 truncate rounded-lg border border-[#272733] bg-[#101015] px-3.5 py-2.5 text-xs text-[#C8C8D4]">
                {settings.customLauncherPath || 'ค้นหาอัตโนมัติ'}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const chosen = await onPickFile('เลือกไฟล์ Minecraft Launcher')
                  if (chosen) await commit({ customLauncherPath: chosen })
                }}
                className="inline-flex h-9 w-[116px] shrink-0 items-center justify-center rounded-lg border border-[#272733] bg-[#17171F] px-3 text-xs font-medium text-[#F4F4F6] hover:border-[#E34DA8]"
              >
                เลือกไฟล์
              </button>
              {settings.customLauncherPath && (
                <button
                  type="button"
                  onClick={() => void commit({ customLauncherPath: '' })}
                  className="h-9 shrink-0 rounded-lg border border-[#272733] px-3 text-xs text-[#8E8E9E] hover:text-[#F4F4F6]"
                >
                  รีเซ็ต
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Repair section */}
        <div className="space-y-4 border-b border-[#22222D] pb-7">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-4 w-4 text-[#F29BD9]" />
            <h2 className="text-sm font-semibold text-[#F4F4F6]">ซ่อมแซมไฟล์มอดแพ็ก</h2>
          </div>
          <p className="text-xs leading-relaxed text-[#8E8E9E]">
            ตรวจสอบความถูกต้องของมอดทุกไฟล์และดาวน์โหลดใหม่เฉพาะไฟล์ที่เสียหายหรือหายไป
            (ไม่ลบเซฟโลก, รูปภาพ, Resource Pack หรือ options.txt)
          </p>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#C8C8D4]">
            <input
              type="checkbox"
              checked={resetSeedConfigs}
              onChange={(e) => setResetSeedConfigs(e.target.checked)}
              className="h-4 w-4 accent-[#E34DA8]"
            />
            <span>รีเซ็ตคอนฟิกเริ่มต้น (เช่น ตั้งค่าเสียงไมค์/HUD กลับเป็นค่าตั้งต้นของเซิร์ฟ)</span>
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={() => onRepair(resetSeedConfigs)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E34DA8]/60 bg-[#E34DA8]/12 px-4 text-xs font-semibold text-[#F29BD9] transition-colors hover:bg-[#E34DA8]/22 disabled:opacity-45"
          >
            <Wrench className="h-3.5 w-3.5" />
            เริ่มซ่อมแซมไฟล์
          </button>
        </div>

        {/* Staff test mode */}
        <div className="flex items-center justify-between gap-6 border-b border-[#22222D] pb-7">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#8E8E9E]" />
              <h2 className="text-sm font-semibold text-[#F4F4F6]">โหมดทดสอบสำหรับทีมงาน</h2>
            </div>
            <p className="text-xs text-[#8E8E9E]">
              เปิดไว้เพื่อให้ทีมงานซิงก์และทดสอบแพตช์ได้ระหว่างเซิร์ฟเวอร์เปิดโหมดปิดปรับปรุง
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.staffTestMode}
            onClick={() => void commit({ staffTestMode: !settings.staffTestMode })}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              settings.staffTestMode ? 'bg-[#E34DA8]' : 'bg-[#272733]'
            }`}
          >
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                settings.staffTestMode ? 'left-6' : 'left-1'
              }`}
            />
          </button>
        </div>

        {/* App Update */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#F4F4F6]">
              Project 4Edstudio Launcher v{appVersion}
            </p>
            <p className="mt-0.5 text-xs text-[#8E8E9E]">
              {updateStatus?.error
                ? updateStatus.error
                : updateStatus?.downloading
                  ? `กำลังดาวน์โหลดอัปเดต v${updateStatus.latestVersion} (${updateStatus.progressPercent}%)...`
                  : updateStatus?.available
                    ? `พบเวอร์ชันใหม่ v${updateStatus.latestVersion}`
                    : updateStatus?.checked
                      ? 'คุณกำลังใช้เวอร์ชันล่าสุดแล้ว'
                      : platform === 'darwin'
                        ? 'ระบบจะแจ้งเตือนเมื่อมีไฟล์ .dmg เวอร์ชันใหม่บน GitHub'
                        : 'รองรับการอัปเดตอัตโนมัติผ่าน GitHub Releases'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {updateStatus?.available && updateStatus.downloaded && updateStatus.canAutoInstall ? (
              <button
                type="button"
                onClick={onInstallUpdate}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#F29BD9] px-4 text-xs font-bold text-[#08080A]"
              >
                <Download className="h-3.5 w-3.5" />
                รีสตาร์ทเพื่ออัปเดต
              </button>
            ) : updateStatus?.available && updateStatus.downloadUrl ? (
              <button
                type="button"
                onClick={() => onOpenExternal(updateStatus.downloadUrl)}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#F29BD9] px-4 text-xs font-bold text-[#08080A]"
              >
                ดาวน์โหลด .dmg
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={Boolean(updateStatus?.downloading)}
                onClick={onCheckUpdate}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#272733] bg-[#17171F] px-4 text-xs font-medium text-[#F4F4F6] hover:border-[#E34DA8] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${updateStatus?.downloading ? 'animate-spin' : ''}`}
                />
                {updateStatus?.downloading ? 'กำลังดาวน์โหลด...' : 'เช็กอัปเดต'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
