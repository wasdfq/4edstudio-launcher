import { useEffect, useRef, useState } from 'react'
import type { RemoteConfig } from '@shared/types'
import logoUrl from '../assets/logo.png'

interface KineticLogoStageProps {
  config: RemoteConfig
  packVersion: string
}

interface GlyphCell {
  bx: number
  by: number
  x: number
  y: number
  vx: number
  vy: number
  char: string
  isStroke: boolean
  alpha: number
  seed: number
}

const STROKE_CHARS = '4ED/+#▪'
const FIELD_CHARS = '.:·'

/**
 * Interactive architectural glyph sculpture rendered from the real 4ED Studio logo.
 * Samples image pixels ONCE on load (zero getImageData inside animation loop),
 * caps DPR at 2, pauses when hidden/reduced-motion, and deflects glyphs around the cursor.
 */
export function KineticLogoStage({ config, packVersion }: KineticLogoStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false
  })
  const [coords, setCoords] = useState({ x: 0, y: 0 })
  const [heroFailed, setHeroFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)

  const hasVideo = Boolean(config.theme.heroVideoUrl) && !videoFailed
  const hasImage = Boolean(config.theme.heroImageUrl) && !heroFailed && !hasVideo
  const showGlyphCanvas = !hasVideo && !hasImage

  useEffect(() => {
    if (!showGlyphCanvas) return
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let rafId = 0
    let destroyed = false
    let cells: GlyphCell[] = []
    let width = 0
    let height = 0
    let cellSize = 10
    let imgLoaded: HTMLImageElement | null = null
    let lastDrawMs = 0

    const accentColor =
      getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#F29BD9'
    const inkMuted =
      getComputedStyle(document.documentElement).getPropertyValue('--ink-3').trim() || '#85858D'

    const rebuildCells = () => {
      const rect = container.getBoundingClientRect()
      width = Math.max(240, Math.floor(rect.width))
      height = Math.max(240, Math.floor(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (!imgLoaded) return

      cellSize = width < 400 ? 7 : 8
      const side = Math.min(width, height) * 0.84
      const cols = Math.max(24, Math.floor(side / cellSize))
      const rows = Math.max(24, Math.floor(side / cellSize))
      const offsetX = Math.floor((width - cols * cellSize) / 2)
      const offsetY = Math.floor((height - rows * cellSize) / 2)

      // Sample ONCE into an offscreen canvas
      const sampler = document.createElement('canvas')
      sampler.width = cols
      sampler.height = rows
      const sctx = sampler.getContext('2d', { willReadFrequently: true })
      if (!sctx) return
      sctx.drawImage(imgLoaded, 0, 0, cols, rows)
      const data = sctx.getImageData(0, 0, cols, rows).data

      const next: GlyphCell[] = []
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const i = (r * cols + c) * 4
          const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
          // Dark strokes of the black-on-pink 4ED Studio logo become luminous pink glyphs
          const isStroke = lum < 0.52
          const seed = Math.abs(Math.sin(r * 12.9898 + c * 78.233))

          if (!isStroke && (r + c) % 3 !== 0) continue

          const bx = offsetX + c * cellSize + cellSize / 2
          const by = offsetY + r * cellSize + cellSize / 2
          const char = isStroke
            ? STROKE_CHARS[(r * 3 + c) % STROKE_CHARS.length]
            : FIELD_CHARS[(r + c) % FIELD_CHARS.length]

          next.push({
            bx,
            by,
            x: bx,
            y: by,
            vx: 0,
            vy: 0,
            char,
            isStroke,
            alpha: isStroke ? 0.96 - lum * 0.25 : 0.14 + seed * 0.08,
            seed
          })
        }
      }
      cells = next
    }

    const renderFrame = (now: number) => {
      if (destroyed) return
      rafId = window.requestAnimationFrame(renderFrame)
      if (document.hidden) return
      if (!prefersReduced && now - lastDrawMs < 24) return
      lastDrawMs = now

      ctx.clearRect(0, 0, width, height)
      ctx.font = `500 ${Math.max(8, cellSize - 1)}px "JetBrains Mono", monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const p = pointerRef.current
      const radius = 88

      for (let i = 0; i < cells.length; i += 1) {
        const cell = cells[i]
        if (!prefersReduced) {
          let tx = cell.bx
          let ty = cell.by
          if (p.active) {
            const dx = cell.bx - p.x
            const dy = cell.by - p.y
            const dist = Math.hypot(dx, dy)
            if (dist < radius && dist > 0.001) {
              const force = (1 - dist / radius) * (cell.isStroke ? 18 : 10)
              tx += (dx / dist) * force
              ty += (dy / dist) * force
            }
          }
          cell.vx = (cell.vx + (tx - cell.x) * 0.16) * 0.72
          cell.vy = (cell.vy + (ty - cell.y) * 0.16) * 0.72
          cell.x += cell.vx
          cell.y += cell.vy
        }

        const displaced = Math.hypot(cell.x - cell.bx, cell.y - cell.by)
        ctx.globalAlpha = cell.isStroke
          ? Math.min(1, cell.alpha + displaced * 0.02)
          : Math.min(0.45, cell.alpha + displaced * 0.025)
        ctx.fillStyle = cell.isStroke ? accentColor : inkMuted
        ctx.fillText(cell.char, cell.x, cell.y)
      }
      ctx.globalAlpha = 1
    }

    const img = new Image()
    img.onload = () => {
      if (destroyed) return
      imgLoaded = img
      rebuildCells()
      rafId = window.requestAnimationFrame(renderFrame)
    }
    img.src = logoUrl

    const ro = new ResizeObserver(() => {
      rebuildCells()
    })
    ro.observe(container)

    return () => {
      destroyed = true
      ro.disconnect()
      window.cancelAnimationFrame(rafId)
    }
  }, [showGlyphCanvas])

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round(e.clientX - rect.left)
    const y = Math.round(e.clientY - rect.top)
    pointerRef.current = { x, y, active: true }
    setCoords({ x, y })
  }

  const handlePointerLeave = () => {
    pointerRef.current.active = false
  }

  const loaderText = config.runtime.loaderVersion
    ? `${config.runtime.modLoader.toUpperCase()} ${config.runtime.loaderVersion}`
    : config.runtime.modLoader.toUpperCase()

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="surface-0 drafting-grid relative flex h-full min-h-0 flex-1 overflow-hidden select-none"
    >
      {/* Corner registration crosshairs (signature detail) */}
      <span className="reg-mark absolute top-4 left-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute top-4 right-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute bottom-4 left-4 z-20" aria-hidden="true" />
      <span className="reg-mark absolute bottom-4 right-4 z-20" aria-hidden="true" />

      {/* Real Hero Media when configured, otherwise Kinetic 4ED Studio Glyph Sculpture */}
      {hasVideo ? (
        <video
          src={config.theme.heroVideoUrl}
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
        <canvas ref={canvasRef} className="relative z-10 h-full w-full" />
      )}

      {/* Subtle architectural elbow callouts (Hipuku-inspired) */}
      <div className="pointer-events-none absolute top-10 right-8 z-20 text-right">
        <p className="font-mono-num ink-3 text-[11px]">
          X {String(coords.x).padStart(4, '0')} / Y {String(coords.y).padStart(4, '0')}
        </p>
      </div>

      <div className="pointer-events-none absolute top-12 left-8 z-20 flex items-start gap-2">
        <span className="mt-1.5 inline-block h-1.5 w-1.5 bg-accent" />
        <div className="font-mono-num text-[11px] leading-tight">
          <p className="ink-1">MC {config.runtime.minecraftVersion}</p>
          <p className="ink-3">{loaderText}</p>
        </div>
      </div>

      <div className="pointer-events-none absolute right-8 bottom-10 z-20 flex items-end gap-2 text-right">
        <div className="font-mono-num text-[11px] leading-tight">
          <p className="ink-1">JAVA {config.runtime.javaVersion}</p>
          <p className="ink-3">
            {packVersion ? `PACK v${packVersion}` : 'READY'}
          </p>
        </div>
        <span className="mb-1.5 inline-block h-1.5 w-1.5 bg-accent" />
      </div>

      {/* Vertical rotated studio edge mark (Huy Phan-inspired) */}
      <span className="vertical-mark font-mono-num ink-3 pointer-events-none absolute bottom-12 left-4 z-20 text-[10px] tracking-[0.18em]">
        4ED // STUDIO
      </span>
    </div>
  )
}
