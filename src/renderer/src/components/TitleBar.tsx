import { Minus, Square, X } from 'lucide-react'
import type { WindowControlAction } from '@shared/types'

interface TitleBarProps {
  projectName: string
  appVersion: string
  onControl: (action: WindowControlAction) => void
}

export function TitleBar({ projectName, appVersion, onControl }: TitleBarProps) {
  return (
    <header className="titlebar-drag flex h-9 shrink-0 items-center justify-between border-b border-[#272733] bg-[#08080A] px-4 select-none">
      <div className="flex items-center gap-2.5 text-xs">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: 'var(--accent-soft)' }}
        />
        <span className="font-display font-semibold tracking-wide text-[#F4F4F6]">
          {projectName}
        </span>
        <span className="text-[#6F6F80]">v{appVersion}</span>
      </div>

      <div className="titlebar-no-drag flex h-full items-center -mr-2">
        <button
          type="button"
          aria-label="Minimize"
          onClick={() => onControl('minimize')}
          className="flex h-full w-10 items-center justify-center text-[#8E8E9E] transition-colors hover:bg-[#17171F] hover:text-[#F4F4F6]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Maximize"
          onClick={() => onControl('maximize')}
          className="flex h-full w-10 items-center justify-center text-[#8E8E9E] transition-colors hover:bg-[#17171F] hover:text-[#F4F4F6]"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          type="button"
          aria-label="Close"
          onClick={() => onControl('close')}
          className="flex h-full w-10 items-center justify-center text-[#8E8E9E] transition-colors hover:bg-[#D9386A] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
