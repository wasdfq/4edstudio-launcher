import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Logo3DCanvas } from './Logo3DCanvas'

interface StartupSplashProps {
  ready: boolean
  projectName?: string
  onComplete: () => void
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1]
const SPLASH_DURATION_MS = 2650
const PROGRESS_DURATION_MS = 2500

export function StartupSplash({
  ready,
  projectName = 'Project 4Edstudio',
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
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
      className="stage-atmosphere fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none"
      role="status"
      aria-label={projectName}
    >
      {/* Window drag strip so frameless window stays movable during intro */}
      <div className="window-drag absolute top-0 right-0 left-0 h-10" />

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

      {/* Centered 3D intro stage */}
      <div className="flex flex-col items-center">
        <div className="relative flex h-80 w-80 items-center justify-center">
          {/* Corner L-brackets animated strictly via transform & opacity */}
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: -10, y: -10 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2"
          />
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: 10, y: -10 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2"
          />
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: -10, y: 10 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2"
          />
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: 10, y: 10 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute right-0 bottom-0 h-5 w-5 border-r-2 border-b-2"
          />

          {/* Expanding architectural frame ring */}
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: [0.9, 1.16], opacity: [0.45, 0] }}
            transition={{ duration: 0.72, delay: 1.45, ease: EASE_OUT_EXPO }}
            className="border-accent pointer-events-none absolute inset-0 border"
          />

          {/* Real 3D extruded emblem dolly-in */}
          <Logo3DCanvas
            mode="splash"
            ariaLabel={projectName}
            className="h-72 w-72"
          />
        </div>

        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.95, ease: EASE_OUT_EXPO }}
          className="bg-accent mt-5 h-px w-36 origin-center"
        />

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 1.05, ease: EASE_OUT_EXPO }}
          className="font-display ink-1 mt-4 text-2xl font-semibold tracking-[-0.02em]"
        >
          {projectName}
        </motion.p>

        {/* Transform-based progress bar */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.25 }}
          className="mt-5 flex w-64 flex-col gap-2"
        >
          <div className="surface-2 h-0.5 w-full overflow-hidden">
            <div
              className="bg-accent h-full origin-left"
              style={{ transform: `scaleX(${percent / 100})` }}
            />
          </div>
          <div className="font-mono-num ink-3 flex items-center justify-between text-[12px]">
            <span>{ready && percent >= 100 ? 'Ready' : 'Initializing'}</span>
            <span>{String(percent).padStart(2, '0')}%</span>
          </div>
        </motion.div>
      </div>

      {ready && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.72 }}
          transition={{ duration: 0.35, delay: 0.2 }}
          className="ink-3 pointer-events-none absolute bottom-6 text-[12px]"
        >
          Click anywhere to skip
        </motion.p>
      )}
    </motion.div>
  )
}
