import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { LOGO_FILL_PATH, LOGO_STROKE_PATHS, LOGO_VIEWBOX } from '../lib/logo-vector'

interface StartupSplashProps {
  ready: boolean
  projectName?: string
  appVersion?: string
  onComplete: () => void
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1]
const SPLASH_DURATION_MS = 2650
const PROGRESS_DURATION_MS = 2550

export function StartupSplash({
  ready,
  projectName = 'Project 4Edstudio',
  appVersion = '1.0.0',
  onComplete
}: StartupSplashProps) {
  const [minTimeElapsed, setMinTimeElapsed] = useState(false)
  const [percent, setPercent] = useState(0)
  const completedRef = useRef(false)

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reduced) {
      setPercent(100)
      const timer = window.setTimeout(() => setMinTimeElapsed(true), 320)
      return () => window.clearTimeout(timer)
    }

    const startMs = performance.now()
    let rafId = 0

    const tick = (now: number) => {
      const elapsed = now - startMs
      const t = Math.min(1, elapsed / PROGRESS_DURATION_MS)
      // Smooth ease-out cubic progress curve
      const eased = 1 - Math.pow(1 - t, 3)
      setPercent(Math.min(100, Math.round(eased * 100)))
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    const timer = window.setTimeout(() => setMinTimeElapsed(true), SPLASH_DURATION_MS)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (minTimeElapsed && ready && !completedRef.current) {
      completedRef.current = true
      onComplete()
    }
  }, [minTimeElapsed, ready, onComplete])

  const handleSkip = () => {
    if (ready && !completedRef.current) {
      completedRef.current = true
      onComplete()
    }
  }

  return (
    <motion.div
      key="startup-splash"
      onClick={handleSkip}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.06 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="surface-0 drafting-grid fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none"
      role="status"
      aria-label={projectName}
    >
      {/* Window drag strip so frameless window stays movable during intro */}
      <div className="titlebar-drag absolute top-0 right-0 left-0 h-10" />

      {/* Outer corner registration crosshairs */}
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, delay: 0.05, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute top-5 left-5"
        aria-hidden="true"
      />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, delay: 0.1, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute top-5 right-5"
        aria-hidden="true"
      />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, delay: 0.15, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute bottom-5 left-5"
        aria-hidden="true"
      />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, delay: 0.2, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute bottom-5 right-5"
        aria-hidden="true"
      />

      {/* Centered Hero Studio Stage */}
      <div className="flex flex-col items-center">
        <div className="relative flex items-center justify-center px-14 py-10">
          {/* Expanding architectural ripple frame firing at fill lock-in */}
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: [0.92, 1.18], opacity: [0.55, 0] }}
            transition={{ duration: 0.65, delay: 1.32, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute inset-0 border"
          />

          {/* Four animated corner L-brackets snapping around emblem */}
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: -8, y: -8 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2"
          />
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: 8, y: -8 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2"
          />
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: -8, y: 8 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2"
          />
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: 8, y: 8 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute right-0 bottom-0 h-5 w-5 border-r-2 border-b-2"
          />

          {/* Horizontal scanner beam sweeping across stage during stroke draw */}
          <motion.span
            aria-hidden="true"
            initial={{ top: '0%', opacity: 0 }}
            animate={{ top: ['0%', '100%'], opacity: [0, 0.85, 0.85, 0] }}
            transition={{ duration: 1.2, delay: 0.15, ease: EASE_OUT_EXPO }}
            className="bg-accent pointer-events-none absolute right-0 left-0 h-px"
          />

          {/* Dual-layer glowing SVG emblem with elastic lock-in & masked sheen sweep */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: [0.92, 1.0, 1.035, 1.0] }}
            transition={{
              opacity: { duration: 0.35, ease: EASE_OUT_EXPO },
              scale: {
                duration: 1.75,
                times: [0, 0.72, 0.84, 1],
                ease: EASE_OUT_EXPO
              }
            }}
            className="relative"
          >
            <svg
              viewBox={LOGO_VIEWBOX}
              className="h-64 w-52 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <filter id="splash-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="4.5" />
                </filter>
                <clipPath id="splash-emblem-clip">
                  <path d={LOGO_FILL_PATH} clipRule="evenodd" />
                </clipPath>
                <linearGradient id="splash-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="white" stopOpacity="0" />
                  <stop offset="50%" stopColor="white" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="white" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Layer 1: Soft laser glow under drawing strokes */}
              <g filter="url(#splash-glow)" opacity={0.45}>
                {LOGO_STROKE_PATHS.map((d, i) => (
                  <motion.path
                    key={`glow-${i}`}
                    d={d}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0, opacity: 0.25 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{
                      pathLength: {
                        duration: 0.85,
                        delay: 0.1 + i * 0.036,
                        ease: EASE_OUT_EXPO
                      },
                      opacity: {
                        duration: 0.2,
                        delay: 0.1 + i * 0.036
                      }
                    }}
                  />
                ))}
              </g>

              {/* Layer 2: Crisp core contour strokes */}
              {LOGO_STROKE_PATHS.map((d, i) => (
                <motion.path
                  key={`core-${i}`}
                  d={d}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={3.0}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0.35 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{
                    pathLength: {
                      duration: 0.85,
                      delay: 0.1 + i * 0.036,
                      ease: EASE_OUT_EXPO
                    },
                    opacity: {
                      duration: 0.2,
                      delay: 0.1 + i * 0.036
                    }
                  }}
                />
              ))}

              {/* Layer 3: Solid evenodd fill lock-in */}
              <motion.path
                d={LOGO_FILL_PATH}
                fillRule="evenodd"
                fill="var(--accent)"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.36, delay: 1.28, ease: EASE_OUT_EXPO }}
              />

              {/* Layer 4: Diagonal specular sheen strictly masked to the emblem */}
              <g clipPath="url(#splash-emblem-clip)">
                <motion.rect
                  x={-320}
                  y={-60}
                  width={130}
                  height={520}
                  fill="url(#splash-sheen)"
                  transform="skewX(-22)"
                  initial={{ x: -320, opacity: 0 }}
                  animate={{ x: 380, opacity: [0, 1, 1, 0] }}
                  transition={{
                    x: { duration: 0.7, delay: 1.48, ease: EASE_OUT_EXPO },
                    opacity: { duration: 0.7, delay: 1.48, times: [0, 0.15, 0.85, 1] }
                  }}
                />
              </g>
            </svg>
          </motion.div>
        </div>

        {/* Bolder editorial divider & wordmark */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.5, delay: 1.15, ease: EASE_OUT_EXPO }}
          className="bg-accent mt-7 h-px w-40 origin-center"
        />

        <motion.p
          initial={{ opacity: 0, letterSpacing: '0.28em' }}
          animate={{ opacity: 1, letterSpacing: '0.14em' }}
          transition={{ duration: 0.55, delay: 1.22, ease: EASE_OUT_EXPO }}
          className="font-display ink-1 mt-4 text-2xl font-bold uppercase"
        >
          {projectName}
        </motion.p>

        {/* Live kinetic 00% -> 100% progress bar & status row */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.3 }}
          className="mt-6 flex w-64 flex-col gap-2"
        >
          <div className="surface-2 h-0.5 w-full overflow-hidden">
            <div
              className="bg-accent h-full transition-none"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="font-mono-num ink-3 flex items-center justify-between text-[11px] tracking-[0.12em]">
            <span>{ready && percent >= 100 ? 'READY' : 'INITIALIZING'}</span>
            <span>{String(percent).padStart(2, '0')}%</span>
          </div>
          <p className="font-mono-num ink-3 text-center text-[10px] tracking-[0.16em]">
            4ED // v{appVersion}
          </p>
        </motion.div>
      </div>

      {/* Subtle bottom skip hint once ready */}
      {ready && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.65 }}
          transition={{ duration: 0.35, delay: 0.2 }}
          className="font-mono-num ink-3 pointer-events-none absolute bottom-6 text-[10px] tracking-[0.18em]"
        >
          CLICK ANYWHERE TO SKIP
        </motion.p>
      )}
    </motion.div>
  )
}
