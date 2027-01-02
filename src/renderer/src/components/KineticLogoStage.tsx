import { useState } from 'react'
import type { RemoteConfig } from '@shared/types'
import logoUrl from '../assets/logo.png'
import { Logo3DCanvas, type Logo3DAttitude } from './Logo3DCanvas'

interface KineticLogoStageProps {
  config: RemoteConfig
  packVersion?: string
  paused?: boolean
  resetSignal?: number
  onAttitudeChange?: (angles: Logo3DAttitude) => void
}

/**
 * Full-bleed background 3D stage for Concept A (Obsidian Tactical).
 * Renders the extruded 4ED Studio WebGL sculpture with monoliths, depth fog,
 * orbital reticle rings, and drifting sparks (or configured hero media).
 */
export function KineticLogoStage({
  config,
  paused = false,
  resetSignal = 0,
  onAttitudeChange
}: KineticLogoStageProps) {
  const [heroFailed, setHeroFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)

  const hasVideo = Boolean(config.theme.heroVideoUrl) && !videoFailed
  const hasImage = Boolean(config.theme.heroImageUrl) && !heroFailed && !hasVideo

  return (
    <div className="stage-atmosphere relative h-full w-full overflow-hidden select-none">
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
        <Logo3DCanvas
          mode="stage"
          paused={paused}
          resetSignal={resetSignal}
          onAttitudeChange={onAttitudeChange}
          ariaLabel={`${config.projectName} interactive 3D emblem`}
        />
      )}
    </div>
  )
}
