import { Minus, Square, X } from 'lucide-react'
import type { WindowControlAction } from '@shared/types'

interface TitleBarProps {
  projectName: string
  appVersion: string
  onControl: (action: WindowControlAction) => void
}

export function TitleBar({ projectName, appVersion, onControl }: TitleBarProps) {
  return (
    <header className="titlebar-drag relative z-30 flex h-9 shrink-0 items-center justify-between border-b border-[rgba(255,255,255,0.06)] bg-[#0B0A0F]/90 px-4 backdrop-blur-md select-none">
      <div className="flex items-center gap-2.5 text-xs">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{
            background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
            boxShadow: '0 0 8px var(--glow)'
          }}
        />
        <span className="font-display font-semibold tracking-wide text-[#F6F4FA]">
          {projectName}
        </span>
        <span className="font-numeric text-[11px] text-[#7D778C]">v{appVersion}</span>
      </div>

      <div className="titlebar-no-drag -mr-2 flex h-full items-center">
        <button
          type="button"
          aria-label="Minimize"
          onClick={() => onControl('minimize')}
          className="flex h-full w-10 items-center justify-center text-[#9892A6] transition-colors hover:bg-white/5 hover:text-[#F6F4FA]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Maximize"
          onClick={() => onControl('maximize')}
          className="flex h-full w-10 items-center justify-center text-[#9892A6] transition-colors hover:bg-white/5 hover:text-[#F6F4FA]"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          type="button"
          aria-label="Close"
          onClick={() => onControl('close')}
          className="flex h-full w-10 items-center justify-center text-[#9892A6] transition-colors hover:bg-[#E11D6F] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
