import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { LOGO_FILL_PATH, LOGO_STROKE_PATHS, LOGO_VIEWBOX } from '../lib/logo-vector'

interface StartupSplashProps {
  ready: boolean
  projectName?: string
  onComplete: () => void
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1]

export function StartupSplash({
  ready,
  projectName = 'Project 4Edstudio',
  onComplete
}: StartupSplashProps) {
  const [minTimeElapsed, setMinTimeElapsed] = useState(false)
  const completedRef = useRef(false)

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const minMs = reduced ? 300 : 1950
    const timer = window.setTimeout(() => setMinTimeElapsed(true), minMs)
    return () => window.clearTimeout(timer)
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
      exit={{ opacity: 0, scale: 1.03, y: -10 }}
      transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
      className="surface-0 drafting-grid fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none"
      role="status"
      aria-label={projectName}
    >
      {/* Window drag strip so frameless window stays movable during intro */}
      <div className="titlebar-drag absolute top-0 right-0 left-0 h-10" />

      {/* Corner registration crosshairs */}
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.05, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute top-5 left-5"
        aria-hidden="true"
      />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.1, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute top-5 right-5"
        aria-hidden="true"
      />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.15, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute bottom-5 left-5"
        aria-hidden="true"
      />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.2, ease: EASE_OUT_EXPO }}
        className="reg-mark pointer-events-none absolute bottom-5 right-5"
        aria-hidden="true"
      />

      {/* Centered emblem glide + progressive SVG stroke draw + evenodd solid fill */}
      <div className="flex flex-col items-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, ease: EASE_OUT_EXPO }}
          className="relative"
        >
          <svg
            viewBox={LOGO_VIEWBOX}
            className="h-44 w-36 overflow-visible"
            aria-hidden="true"
          >
            {/* Layer 1: Staggered contour drawing */}
            {LOGO_STROKE_PATHS.map((d, i) => (
              <motion.path
                key={i}
                d={d}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0.25 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{
                  pathLength: {
                    duration: 0.72,
                    delay: 0.08 + i * 0.032,
                    ease: EASE_OUT_EXPO
                  },
                  opacity: {
                    duration: 0.22,
                    delay: 0.08 + i * 0.032
                  }
                }}
              />
            ))}

            {/* Layer 2: Solid evenodd fill lock-in */}
            <motion.path
              d={LOGO_FILL_PATH}
              fillRule="evenodd"
              fill="var(--accent)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.42, delay: 1.12, ease: EASE_OUT_EXPO }}
            />
          </svg>
        </motion.div>

        {/* Editorial divider & wordmark */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.95, ease: EASE_OUT_EXPO }}
          className="bg-accent mt-6 h-px w-24 origin-center"
        />

        <motion.p
          initial={{ opacity: 0, letterSpacing: '0.24em' }}
          animate={{ opacity: 1, letterSpacing: '0.16em' }}
          transition={{ duration: 0.55, delay: 1.05, ease: EASE_OUT_EXPO }}
          className="font-display ink-1 mt-4 text-base font-semibold uppercase"
        >
          {projectName}
        </motion.p>

        <motion.p
          key={ready ? 'ready' : 'init'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.28, delay: ready ? 0 : 1.15 }}
          className="font-mono-num ink-3 mt-1.5 text-[11px] tracking-[0.14em]"
        >
          {ready ? 'READY' : 'INITIALIZING...'}
        </motion.p>
      </div>
    </motion.div>
  )
}
