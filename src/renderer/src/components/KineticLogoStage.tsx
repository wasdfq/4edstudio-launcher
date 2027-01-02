import { Pause, Play, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type { RemoteConfig } from '@shared/types'
import logoUrl from '../assets/logo.png'
import { playClickSound } from '../lib/ui-sound'
import { Logo3DCanvas, type Logo3DAttitude } from './Logo3DCanvas'

interface KineticLogoStageProps {
  config: RemoteConfig
  packVersion: string
}

/**
 * Interactive 3D emblem stage for Project 4Edstudio.
 * Renders the extruded 4ED Studio WebGL sculpture (or configured hero media),
 * supports pointer tilt, 360-degree drag orbit, double-click reset, and motion pause.
 */
export function KineticLogoStage({ config, packVersion }: KineticLogoStageProps) {
  const [attitude, setAttitude] = useState<Logo3DAttitude>({ yawDeg: 10, pitchDeg: -3 })
  const [paused, setPaused] = useState(false)
  const [resetSignal, setResetSignal] = useState(0)
  const [heroFailed, setHeroFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)

  const hasVideo = Boolean(config.theme.heroVideoUrl) && !videoFailed
  const hasImage = Boolean(config.theme.heroImageUrl) && !heroFailed && !hasVideo
  const show3DStage = !hasVideo && !hasImage

  const loaderLabel = config.runtime.modLoader === 'neoforge'
    ? 'NeoForge'
    : config.runtime.modLoader.charAt(0).toUpperCase() + config.runtime.modLoader.slice(1)
  const loaderText = config.runtime.loaderVersion
    ? `${loaderLabel} ${config.runtime.loaderVersion}`
    : loaderLabel

  const handleTogglePause = () => {
    playClickSound()
    setPaused((prev) => !prev)
  }

  const handleReset = () => {
    playClickSound()
    setResetSignal((n) => n + 1)
  }

  return (
    <div className="stage-atmosphere relative flex h-full min-h-0 flex-1 overflow-hidden select-none">
      {/* Corner registration crosshairs */}
      <span className="reg-mark absolute top-4 left-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute top-4 right-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute bottom-4 left-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute bottom-4 right-4 z-20" aria-hidden="true" />

      {/* Real hero media when configured, otherwise live extruded 3D 4ED Studio emblem */}
      {hasVideo ? (
        <video
          src={config.theme.heroVideoUrl}
          poster={logoUrl}
          autoPlay
          loop
          muted
          playsInline
          onError={() => setVideoFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : hasImage ? (
        <img
          src={config.theme.heroImageUrl}
          alt={config.projectName}
          onError={() => setHeroFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="relative z-10 h-full w-full">
          <Logo3DCanvas
            mode="stage"
            paused={paused}
            resetSignal={resetSignal}
            onAttitudeChange={setAttitude}
            ariaLabel={`${config.projectName} interactive 3D emblem`}
          />
        </div>
      )}

      {/* Top-left live runtime facts */}
      <div className="pointer-events-none absolute top-7 left-7 z-20">
        <div className="font-mono-num text-[12px] leading-snug">
          <p className="ink-1 font-medium">Minecraft {config.runtime.minecraftVersion}</p>
          <p className="ink-3">{loaderText}</p>
        </div>
      </div>

      {/* Top-right 3D attitude readout & motion controls */}
      {show3DStage && (
        <div className="absolute top-7 right-7 z-20 flex items-center gap-2">
          <div className="font-mono-num ink-3 pointer-events-none pr-1 text-right text-[11px] leading-tight">
            <p>Yaw {attitude.yawDeg}°</p>
            <p>Pitch {attitude.pitchDeg}°</p>
          </div>
          <button
            type="button"
            onClick={handleTogglePause}
            aria-label={paused ? 'Resume 3D motion' : 'Pause 3D motion'}
            title={paused ? 'Resume 3D motion' : 'Pause 3D motion'}
            className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[5px]"
          >
            {paused ? (
              <Play className="ink-1 h-3.5 w-3.5" strokeWidth={1.6} />
            ) : (
              <Pause className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset 3D view"
            title="Reset 3D view"
            className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[5px]"
          >
            <RotateCcw className="ink-2 h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>
      )}

      {/* Bottom-left concise interaction hint */}
      {show3DStage && (
        <p className="ink-3 pointer-events-none absolute bottom-7 left-7 z-20 text-[12px]">
          Drag to orbit, double-click to reset
        </p>
      )}

      {/* Bottom-right Java & pack facts */}
      <div className="pointer-events-none absolute right-7 bottom-7 z-20 text-right">
        <div className="font-mono-num text-[12px] leading-snug">
          <p className="ink-1 font-medium">Java {config.runtime.javaVersion}</p>
          <p className="ink-3">{packVersion ? `Pack v${packVersion}` : 'Ready'}</p>
        </div>
      </div>
    </div>
  )
}
