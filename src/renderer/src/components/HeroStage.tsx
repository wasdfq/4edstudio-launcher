import { Check, Copy, RefreshCw, ShieldAlert, User, WifiOff } from 'lucide-react'
import { useState } from 'react'
import type { DetectedPlayer, RemoteConfig, ServerStatus } from '@shared/types'
import logoUrl from '../assets/logo.png'

interface HeroStageProps {
  config: RemoteConfig
  configFromCache: boolean
  configWarning?: string
  serverStatus: ServerStatus
  player: DetectedPlayer | null
  refreshing: boolean
  onRefresh: () => void
}

function formatLoaderLabel(loader: string, loaderVersion: string): string {
  const cap = loader.charAt(0).toUpperCase() + loader.slice(1)
  return loaderVersion ? `${cap} ${loaderVersion}` : cap
}

export function HeroStage({
  config,
  configFromCache,
  configWarning,
  serverStatus,
  player,
  refreshing,
  onRefresh
}: HeroStageProps) {
  const [copied, setCopied] = useState(false)
  const [heroFailed, setHeroFailed] = useState(false)

  const displayAddress =
    config.server.port === 25565 ? config.server.host : `${config.server.host}:${config.server.port}`

  const handleCopyIp = async () => {
    try {
      await navigator.clipboard.writeText(displayAddress)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard fallback ignored
    }
  }

  return (
    <section className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[#08080A] px-9 py-8">
      {/* Intentional architectural geometric backdrop (zero AI artwork) */}
      {config.theme.heroImageUrl && !heroFailed ? (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={config.theme.heroImageUrl}
            alt=""
            onError={() => setHeroFailed(true)}
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080A] via-[#08080A]/75 to-[#08080A]/50" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <svg
            aria-hidden="true"
            className="h-full w-full opacity-[0.18]"
            viewBox="0 0 1000 600"
            preserveAspectRatio="xMidYMid slice"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern
                id="studio-grid"
                width="48"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 48 0 L 0 0 0 48"
                  fill="none"
                  stroke="#3A3A4A"
                  strokeWidth="0.8"
                />
              </pattern>
            </defs>
            <rect width="1000" height="600" fill="url(#studio-grid)" />
            <line
              x1="580"
              y1="0"
              x2="1000"
              y2="372"
              stroke="#E34DA8"
              strokeWidth="1.4"
              strokeOpacity="0.65"
            />
            <line
              x1="720"
              y1="0"
              x2="1000"
              y2="252"
              stroke="#F29BD9"
              strokeWidth="1"
              strokeOpacity="0.5"
            />
            <polygon
              points="760,108 920,168 820,348 660,288"
              fill="none"
              stroke="#F29BD9"
              strokeWidth="0.9"
              strokeOpacity="0.38"
            />
          </svg>
          {/* Large subtle monochrome brand silhouette on far right */}
          <img
            src={logoUrl}
            alt=""
            className="absolute -right-10 top-12 h-72 w-72 rotate-[-6deg] rounded-[36px] object-cover opacity-[0.07] grayscale"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#08080A] via-[#08080A]/40 to-transparent" />
        </div>
      )}

      {/* Top status strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#272733] bg-[#101015]/90 px-3.5 py-1.5 text-xs font-medium">
            <span
              className={`h-2 w-2 rounded-full ${
                serverStatus.online ? 'bg-emerald-400' : 'bg-[#6F6F80]'
              }`}
            />
            {serverStatus.online ? (
              <span className="text-[#F4F4F6]">
                ออนไลน์ · {serverStatus.playersOnline}/{serverStatus.playersMax} คน
                {serverStatus.latencyMs !== null && (
                  <span className="ml-1.5 text-[#8E8E9E]">{serverStatus.latencyMs}ms</span>
                )}
              </span>
            ) : (
              <span className="text-[#8E8E9E]">เซิร์ฟเวอร์ออฟไลน์</span>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="รีเฟรชสถานะเซิร์ฟเวอร์"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#272733] bg-[#101015]/90 text-[#8E8E9E] transition-colors hover:border-[#3A3A4A] hover:text-[#F4F4F6] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {player && (
          <div className="inline-flex items-center gap-2 rounded-full border border-[#272733] bg-[#101015]/90 px-3.5 py-1.5 text-xs text-[#C7C7D4]">
            <User className="h-3.5 w-3.5 text-[#F29BD9]" />
            <span>{player.name}</span>
          </div>
        )}
      </div>

      {/* Main studio centerpiece */}
      <div className="relative z-10 flex flex-col gap-5 py-6">
        <div className="flex items-center gap-5">
          <div className="h-[74px] w-[74px] shrink-0 overflow-hidden rounded-2xl border border-[#3A3A4A]/70 bg-[#F29BD9]">
            <img src={logoUrl} alt="4Edstudio" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-[36px] font-bold leading-[1.08] tracking-[-0.02em] text-[#F4F4F6]">
              {config.projectName}
            </h1>
            <p className="mt-1.5 text-sm text-[#A5A5B5]">{config.server.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            onClick={handleCopyIp}
            className="inline-flex items-center gap-2 rounded-lg border border-[#272733] bg-[#101015]/95 px-3 py-2 text-[#F4F4F6] transition-colors hover:border-[#E34DA8]"
          >
            <span className="font-display tracking-wide">{displayAddress}</span>
            {copied ? (
              <span className="inline-flex items-center gap-1 text-[#F29BD9]">
                <Check className="h-3.5 w-3.5" />
                คัดลอกแล้ว
              </span>
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#8E8E9E]" />
            )}
          </button>

          <span className="rounded-lg border border-[#272733] bg-[#101015]/80 px-3 py-2 text-[#B8B8C7]">
            Minecraft {config.runtime.minecraftVersion}
          </span>
          <span className="rounded-lg border border-[#272733] bg-[#101015]/80 px-3 py-2 text-[#B8B8C7]">
            {formatLoaderLabel(config.runtime.modLoader, config.runtime.loaderVersion)}
          </span>
          <span className="rounded-lg border border-[#272733] bg-[#101015]/80 px-3 py-2 text-[#B8B8C7]">
            Java {config.runtime.javaVersion}
          </span>
        </div>

        {config.maintenance.enabled && (
          <div className="flex max-w-xl items-start gap-3 rounded-xl border border-[#E34DA8]/50 bg-[#E34DA8]/10 px-4 py-3 text-sm">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F29BD9]" />
            <div>
              <p className="font-medium text-[#F4F4F6]">เซิร์ฟเวอร์กำลังปิดปรับปรุง</p>
              <p className="mt-0.5 text-xs text-[#D5B7CB]">
                {config.maintenance.message || 'ทีมงานกำลังอัปเดตระบบ กรุณารอสักครู่'}
              </p>
            </div>
          </div>
        )}

        {configFromCache && configWarning && (
          <div className="flex max-w-xl items-center gap-2.5 rounded-lg border border-[#272733] bg-[#101015]/90 px-3.5 py-2 text-xs text-[#A5A5B5]">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#8E8E9E]" />
            <span>{configWarning}</span>
          </div>
        )}
      </div>

      {/* Bottom meta note */}
      <div className="relative z-10 text-xs text-[#7E7E90]">
        {serverStatus.online && serverStatus.motd ? (
          <p className="truncate">{serverStatus.motd}</p>
        ) : (
          <p>
            ซิงก์มอดและปักหมุด IP แยกโฟลเดอร์ไว้ให้เรียบร้อย — ไม่กระทบ .minecraft เดิมของคุณ
          </p>
        )}
      </div>
    </section>
  )
}
