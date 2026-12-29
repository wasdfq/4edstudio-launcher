import { motion } from 'motion/react'
import logoUrl from '../assets/logo.png'

interface SplashScreenProps {
  projectName: string
}

export function SplashScreen({ projectName }: SplashScreenProps) {
  return (
    <motion.div
      key="splash"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0B0A0F]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1.15 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        className="pointer-events-none absolute h-80 w-80 rounded-full blur-[90px]"
        style={{
          background:
            'radial-gradient(circle, rgba(242,141,203,0.45) 0%, rgba(167,139,250,0.22) 50%, transparent 75%)'
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.72, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        className="relative h-24 w-24 overflow-hidden rounded-[22px] border border-white/15 bg-[#F28DCB]"
        style={{ boxShadow: '0 0 42px rgba(242,141,203,0.45)' }}
      >
        <img src={logoUrl} alt="4Edstudio" className="h-full w-full object-cover" />
      </motion.div>

      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.16, duration: 0.35 }}
        className="font-display relative mt-5 text-2xl font-bold tracking-[-0.02em] text-[#F6F4FA]"
      >
        {projectName}
      </motion.p>

      <motion.div
        initial={{ scaleX: 0, opacity: 0.4 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ delay: 0.18, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="relative mt-4 h-[2px] w-32 origin-center rounded-full"
        style={{
          background: 'linear-gradient(90deg, transparent, var(--accent), var(--accent-2), transparent)'
        }}
      />
    </motion.div>
  )
}
