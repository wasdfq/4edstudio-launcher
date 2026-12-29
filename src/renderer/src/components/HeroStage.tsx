import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  RefreshCw,
  ShieldAlert,
  WifiOff
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { NewsItem, RemoteConfig, ServerStatus } from '@shared/types'
import type { UiCopy } from '../lib/i18n'
import { playClickSound, playHoverSound } from '../lib/ui-sound'
import logoUrl from '../assets/logo.png'

interface HeroStageProps {
  config: RemoteConfig
  configFromCache: boolean
  configWarning?: string
  serverStatus: ServerStatus
  featuredNews: NewsItem[]
  refreshing: boolean
  copy: UiCopy
  onRefresh: () => void
  onOpenExternal: (url: string) => void
}

function formatLoaderLabel(loader: string, loaderVersion: string): string {
  const cap = loader.charAt(0).toUpperCase() + loader.slice(1)
  return loaderVersion ? `${cap} ${loaderVersion}` : cap
}

function PlayerHeadChip({ name, id }: { name: string; id: string }) {
  const [failed, setFailed] = useState(false)
  const avatarKey = id || name
  const initials = name.slice(0, 1).toUpperCase() || '?'

  return (
    <div
      title={name}
      className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-lg border-2 border-[#13111A] bg-[#241E33] text-[10px] font-bold text-[#F28DCB] shadow-md"
    >
      {!failed ? (
        <img
          src={`https://mc-heads.net/avatar/${encodeURIComponent(avatarKey)}/48`}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  )
}

export function HeroStage({
  config,
  configFromCache,
  configWarning,
  serverStatus,
  featuredNews,
  refreshing,
  copy,
  onRefresh,
  onOpenExternal
}: HeroStageProps) {
  const [copied, setCopied] = useState(false)
  const [heroFailed, setHeroFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const [slideIdx, setSlideIdx] = useState(0)

  const displayAddress =
    config.server.port === 25565 ? config.server.host : `${config.server.host}:${config.server.port}`

  useEffect(() => {
    if (featuredNews.length <= 1) return
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % featuredNews.length)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [featuredNews.length])

  const safeIdx = featuredNews.length > 0 ? slideIdx % featuredNews.length : 0
  const currentSlide = featuredNews[safeIdx]

  const sampleHeads = serverStatus.playersSample.slice(0, 6)
  const overflowCount = Math.max(0, serverStatus.playersOnline - sampleHeads.length)

  const handleCopyIp = async () => {
    try {
      playClickSound()
      await navigator.clipboard.writeText(displayAddress)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <section className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[#0B0A0F] px-8 py-7">
      {/* Living Hero Backdrop (video loop / Ken Burns real screenshot / breathing ambient studio) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {config.theme.heroVideoUrl && !videoFailed ? (
          <video
            src={config.theme.heroVideoUrl}
            autoPlay
            loop
            muted
            playsInline
            onError={() => setVideoFailed(true)}
            className="h-full w-full scale-[1.02] object-cover opacity-55"
          />
        ) : config.theme.heroImageUrl && !heroFailed ? (
          <img
            src={config.theme.heroImageUrl}
            alt=""
            onError={() => setHeroFailed(true)}
            className="ken-burns h-full w-full object-cover opacity-55"
          />
        ) : (
          <>
            {/* Breathing cinematic pink-violet ambient lighting (zero AI images) */}
            <div
              className="ambient-breath absolute -right-24 -top-24 h-[460px] w-[460px] rounded-full blur-[110px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(242,141,203,0.34) 0%, rgba(167,139,250,0.22) 55%, transparent 75%)'
              }}
            />
            <div
              className="ambient-breath absolute -bottom-32 left-10 h-[360px] w-[360px] rounded-full blur-[120px]"
              style={{
                background: 'radial-gradient(circle, rgba(167,139,250,0.24) 0%, transparent 70%)',
                animationDelay: '-6s'
              }}
            />
            <svg
              aria-hidden="true"
              className="h-full w-full opacity-[0.14]"
              viewBox="0 0 1000 600"
              preserveAspectRatio="xMidYMid slice"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <pattern id="studio-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                  <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#FFFFFF" strokeWidth="0.45" strokeOpacity="0.45" />
                </pattern>
              </defs>
              <rect width="1000" height="600" fill="url(#studio-grid)" />
              <line x1="560" y1="0" x2="1000" y2="390" stroke="#F28DCB" strokeWidth="1.5" strokeOpacity="0.65" />
              <line x1="700" y1="0" x2="1000" y2="270" stroke="#A78BFA" strokeWidth="1.1" strokeOpacity="0.55" />
              <polygon
                points="740,95 925,165 825,355 645,280"
                fill="none"
                stroke="#F28DCB"
                strokeWidth="0.9"
                strokeOpacity="0.35"
              />
            </svg>
            <img
              src={logoUrl}
              alt=""
              className="ken-burns absolute -right-12 top-6 h-[320px] w-[320px] rotate-[-6deg] rounded-[42px] object-cover opacity-[0.075] grayscale"
            />
          </>
        )}

        {/* Readability dark scrims from left & bottom */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0A0F]/92 via-[#0B0A0F]/55 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A0F] via-transparent to-[#0B0A0F]/35" />
        {/* 3.5% cinematic film grain */}
        <div className="film-grain absolute inset-0" />
      </div>

      {/* Top Glassmorphic Live Server Status Card */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="studio-glass inline-flex flex-wrap items-center gap-3.5 rounded-2xl px-4 py-2.5 shadow-xl">
          <div className="flex items-center gap-2.5">
            <span
              className={`relative h-2.5 w-2.5 rounded-full ${
                serverStatus.online ? 'pulse-ring bg-emerald-400' : 'bg-[#6F6A80]'
              }`}
            />
            <span className="text-xs font-semibold text-[#F6F4FA]">
              {serverStatus.online ? copy.online : copy.offline}
            </span>
          </div>

          <span className="h-3.5 w-px bg-white/10" />

          {serverStatus.online ? (
            <>
              <span className="font-numeric text-xs font-semibold text-[#F6F4FA]">
                {serverStatus.playersOnline}
                <span className="text-[#9892A6]">/{serverStatus.playersMax}</span>
                <span className="ml-1 font-sans font-normal text-[#9892A6]">
                  {copy.playersUnit}
                </span>
              </span>

              {serverStatus.latencyMs !== null && (
                <>
                  <span className="h-3.5 w-px bg-white/10" />
                  <span className="font-numeric text-xs text-emerald-300">
                    {serverStatus.latencyMs}ms
                  </span>
                </>
              )}

              {sampleHeads.length > 0 && (
                <>
                  <span className="h-3.5 w-px bg-white/10" />
                  <div className="flex items-center -space-x-2">
                    {sampleHeads.map((p) => (
                      <PlayerHeadChip key={p.id || p.name} name={p.name} id={p.id} />
                    ))}
                    {overflowCount > 0 && (
                      <div className="font-numeric flex h-7 min-w-7 items-center justify-center rounded-lg border-2 border-[#13111A] bg-[#261E36] px-1.5 text-[10px] font-bold text-[#F28DCB]">
                        +{overflowCount}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            <span className="text-xs text-[#9892A6]">{displayAddress}</span>
          )}

          <button
            type="button"
            onMouseEnter={playHoverSound}
            onClick={() => {
              playClickSound()
              onRefresh()
            }}
            disabled={refreshing}
            title="Refresh"
            className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-[#9892A6] transition-colors hover:bg-white/10 hover:text-[#F6F4FA] disabled:opacity-45"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Hero Identity */}
      <div className="relative z-10 flex flex-col gap-4 py-4">
        <div className="flex items-center gap-5">
          <div
            className="h-[78px] w-[78px] shrink-0 overflow-hidden rounded-[20px] border border-white/15 bg-[#F28DCB]"
            style={{ boxShadow: '0 0 32px -6px rgba(242,141,203,0.45)' }}
          >
            <img src={logoUrl} alt="4Edstudio" className="h-full w-full object-cover" />
          </div>

          <div className="min-w-0">
            <h1 className="font-display text-[52px] font-bold leading-[1.02] tracking-[-0.02em] text-[#F6F4FA] drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
              {config.projectName}
            </h1>
            <p className="mt-1 text-sm font-medium text-[#C8C0D6]">{config.server.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onMouseEnter={playHoverSound}
            onClick={() => void handleCopyIp()}
            className="studio-glass inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[#F6F4FA] transition-all hover:shadow-[0_0_20px_-8px_rgba(242,141,203,0.5)]"
          >
            <span className="font-numeric font-medium tracking-wide">{displayAddress}</span>
            {copied ? (
              <span className="inline-flex items-center gap-1 text-[#F28DCB]">
                <Check className="h-3.5 w-3.5" />
                {copy.copied}
              </span>
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#9892A6]" />
            )}
          </button>

          <span className="studio-glass font-numeric rounded-xl px-3 py-2 text-[#C8C0D6]">
            MC {config.runtime.minecraftVersion}
          </span>
          <span className="studio-glass font-numeric rounded-xl px-3 py-2 text-[#C8C0D6]">
            {formatLoaderLabel(config.runtime.modLoader, config.runtime.loaderVersion)}
          </span>
          <span className="studio-glass font-numeric rounded-xl px-3 py-2 text-[#C8C0D6]">
            Java {config.runtime.javaVersion}
          </span>
        </div>

        {config.maintenance.enabled && (
          <div className="flex max-w-xl items-start gap-3 rounded-xl border border-[#F28DCB]/40 bg-[#F28DCB]/12 px-4 py-2.5 text-sm backdrop-blur-md">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F28DCB]" />
            <div>
              <p className="font-semibold text-[#F6F4FA]">{copy.maintenanceLocked}</p>
              <p className="text-xs text-[#DFC4D7]">
                {config.maintenance.message || 'ทีมงานกำลังอัปเดตระบบ กรุณารอสักครู่'}
              </p>
            </div>
          </div>
        )}

        {configFromCache && configWarning && (
          <div className="flex max-w-xl items-center gap-2 rounded-lg border border-white/10 bg-[#13111A]/85 px-3 py-1.5 text-xs text-[#A8A1B8] backdrop-blur-md">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{configWarning}</span>
          </div>
        )}
      </div>

      {/* Featured News Carousel below Hero */}
      {currentSlide ? (
        <div className="relative z-10">
          <div className="studio-glass studio-card-hover overflow-hidden rounded-2xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex min-h-[96px] items-stretch"
              >
                {currentSlide.imageUrl ? (
                  <div className="relative w-40 shrink-0 overflow-hidden bg-[#1B1826]">
                    <img
                      src={currentSlide.imageUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#13111A]/90" />
                  </div>
                ) : (
                  <div
                    className="w-1.5 shrink-0"
                    style={{
                      background: 'linear-gradient(180deg, var(--accent), var(--accent-2))'
                    }}
                  />
                )}

                <div className="flex min-w-0 flex-1 items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className="rounded-md px-2 py-0.5 font-semibold"
                        style={{
                          backgroundColor: 'rgba(242, 141, 203, 0.16)',
                          color: 'var(--accent)'
                        }}
                      >
                        {currentSlide.tag || copy.featuredNews}
                      </span>
                      <span className="font-numeric text-[#898299]">{currentSlide.date}</span>
                    </div>
                    <h3 className="font-display mt-1 truncate text-[16px] font-semibold text-[#F6F4FA]">
                      {currentSlide.title}
                    </h3>
                    {currentSlide.summary && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-[#A8A1B8]">
                        {currentSlide.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {currentSlide.url && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound()
                          onOpenExternal(currentSlide.url)
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/8 px-3 text-xs font-medium text-[#F28DCB] transition-colors hover:bg-white/14"
                      >
                        {copy.readMore}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {featuredNews.length > 1 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Previous"
                          onClick={() => {
                            playClickSound()
                            setSlideIdx(
                              (prev) => (prev - 1 + featuredNews.length) % featuredNews.length
                            )
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-[#9892A6] hover:bg-white/12 hover:text-[#F6F4FA]"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next"
                          onClick={() => {
                            playClickSound()
                            setSlideIdx((prev) => (prev + 1) % featuredNews.length)
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-[#9892A6] hover:bg-white/12 hover:text-[#F6F4FA]"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {featuredNews.length > 1 && (
            <div className="mt-2.5 flex items-center justify-center gap-1.5">
              {featuredNews.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    idx === safeIdx ? 'w-6 bg-[#F28DCB]' : 'w-1.5 bg-white/20 hover:bg-white/35'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div aria-hidden="true" />
      )}
    </section>
  )
}
