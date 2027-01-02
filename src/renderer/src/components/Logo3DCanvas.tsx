import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { createLogoExtrudeGeometry } from '../lib/logo-3d-geometry'
import { LOGO_FILL_PATH, LOGO_VIEWBOX } from '../lib/logo-vector'

export interface Logo3DAttitude {
  yawDeg: number
  pitchDeg: number
}

interface Logo3DCanvasProps {
  mode: 'stage' | 'splash'
  paused?: boolean
  resetSignal?: number
  onAttitudeChange?: (angles: Logo3DAttitude) => void
  ariaLabel?: string
  className?: string
}

function readTokenColor(name: string, fallback: string): THREE.Color {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return new THREE.Color(raw || fallback)
  } catch {
    return new THREE.Color(fallback)
  }
}

function buildStudioEnvironment(renderer: THREE.WebGLRenderer, accent: THREE.Color): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x09070d)

  const panelGeo = new THREE.PlaneGeometry(8, 8)
  const keyMat = new THREE.MeshBasicMaterial({ color: 0xfff1fa, side: THREE.DoubleSide })
  const keyPanel = new THREE.Mesh(panelGeo, keyMat)
  keyPanel.position.set(5, 4, 6)
  keyPanel.lookAt(0, 0, 0)
  envScene.add(keyPanel)

  const rimMat = new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide })
  const rimPanel = new THREE.Mesh(panelGeo, rimMat)
  rimPanel.position.set(-6, 2, -4)
  rimPanel.lookAt(0, 0, 0)
  envScene.add(rimPanel)

  const fillMat = new THREE.MeshBasicMaterial({ color: 0x6f5e7a, side: THREE.DoubleSide })
  const fillPanel = new THREE.Mesh(panelGeo, fillMat)
  fillPanel.position.set(0, -6, 3)
  fillPanel.lookAt(0, 0, 0)
  envScene.add(fillPanel)

  const target = pmrem.fromScene(envScene, 0.04)

  panelGeo.dispose()
  keyMat.dispose()
  rimMat.dispose()
  fillMat.dispose()
  pmrem.dispose()

  return target
}

function createArchitecturalGrid(color: THREE.Color): THREE.LineSegments {
  const size = 18
  const divisions = 24
  const half = size / 2
  const step = size / divisions
  const positions: number[] = []

  for (let i = 0; i <= divisions; i += 1) {
    const p = -half + i * step
    positions.push(-half, 0, p, half, 0, p)
    positions.push(p, 0, -half, p, 0, half)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.16
  })
  const grid = new THREE.LineSegments(geo, mat)
  grid.position.y = -2.08
  return grid
}

function createCeilingRails(color: THREE.Color): THREE.LineSegments {
  const positions = [
    -9, 2.65, -4.2, 9, 2.65, -4.2,
    -9, 2.2, -6.2, 9, 2.2, -6.2,
    -5.4, 2.65, -4.2, -5.4, -2.08, -4.2,
    5.4, 2.65, -4.2, 5.4, -2.08, -4.2
  ]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.1
  })
  return new THREE.LineSegments(geo, mat)
}

interface MonolithBundle {
  group: THREE.Group
  geometries: THREE.BufferGeometry[]
  materials: THREE.Material[]
  items: Array<{ mesh: THREE.Group; baseY: number; phase: number }>
}

function createBackdropMonoliths(accent: THREE.Color): MonolithBundle {
  const group = new THREE.Group()
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const items: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = []

  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x15111b,
    metalness: 0.72,
    roughness: 0.34,
    transparent: true,
    opacity: 0.82
  })
  const rimMat = new THREE.LineBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.24
  })
  materials.push(slabMat, rimMat)

  const specs = [
    { x: -4.6, y: 0.4, z: -4.4, w: 0.88, h: 3.4, d: 0.22, ry: 0.34, phase: 0.2 },
    { x: 4.8, y: -0.3, z: -5.0, w: 0.96, h: 3.8, d: 0.24, ry: -0.42, phase: 1.5 },
    { x: -3.2, y: -1.2, z: -6.2, w: 1.12, h: 2.8, d: 0.2, ry: 0.18, phase: 2.8 },
    { x: 3.6, y: 1.3, z: -5.8, w: 0.78, h: 2.6, d: 0.2, ry: -0.26, phase: 4.1 }
  ]

  for (const s of specs) {
    const holder = new THREE.Group()
    holder.position.set(s.x, s.y, s.z)
    holder.rotation.y = s.ry

    const boxGeo = new THREE.BoxGeometry(s.w, s.h, s.d)
    const mesh = new THREE.Mesh(boxGeo, slabMat)
    holder.add(mesh)

    const edgeGeo = new THREE.EdgesGeometry(boxGeo)
    const lines = new THREE.LineSegments(edgeGeo, rimMat)
    holder.add(lines)

    geometries.push(boxGeo, edgeGeo)
    group.add(holder)
    items.push({ mesh: holder, baseY: s.y, phase: s.phase })
  }

  return { group, geometries, materials, items }
}

function createSparkField(accent: THREE.Color): {
  points: THREE.Points
  geo: THREE.BufferGeometry
  mat: THREE.PointsMaterial
  speeds: Float32Array
} {
  const count = 180
  const positions = new Float32Array(count * 3)
  const speeds = new Float32Array(count)

  // Deterministic pseudo-random distribution for clean repeatable depth
  let seed = 40731
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (nextRand() - 0.5) * 14
    positions[i * 3 + 1] = -3.5 + nextRand() * 7.3
    positions[i * 3 + 2] = -6.0 + nextRand() * 7.5
    speeds[i] = 0.08 + nextRand() * 0.14
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const sparkColor = accent.clone().lerp(new THREE.Color(0xf8eef5), 0.55)
  const mat = new THREE.PointsMaterial({
    color: sparkColor,
    size: 0.036,
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  })

  const points = new THREE.Points(geo, mat)
  return { points, geo, mat, speeds }
}

export function Logo3DCanvas({
  mode,
  paused = false,
  resetSignal = 0,
  onAttitudeChange,
  ariaLabel = 'Project 4Edstudio interactive 3D emblem',
  className = ''
}: Logo3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pausedRef = useRef(paused)
  const attitudeCbRef = useRef(onAttitudeChange)
  const resetHandlerRef = useRef<(() => void) | null>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  pausedRef.current = paused
  attitudeCbRef.current = onAttitudeChange

  useEffect(() => {
    if (resetSignal > 0) {
      resetHandlerRef.current?.()
    }
  }, [resetSignal])

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      })
    } catch {
      setWebglFailed(true)
      return
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18

    const accentColor = readTokenColor('--accent', '#f29bd9')
    const inkColor = readTokenColor('--ink-1', '#f4eef2')

    const scene = new THREE.Scene()
    if (mode === 'stage') {
      scene.fog = new THREE.FogExp2(0x09070d, 0.072)
    }

    const envTarget = buildStudioEnvironment(renderer, accentColor)
    scene.environment = envTarget.texture

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
    camera.position.set(0, 0.12, mode === 'splash' ? 7.8 : 6.0)

    // 3-point studio lighting + sweeping specular point light
    const ambient = new THREE.AmbientLight(0xf6eaf2, 0.34)
    scene.add(ambient)

    const keyLight = new THREE.DirectionalLight(0xfff5fb, 2.4)
    keyLight.position.set(3.2, 3.6, 5.2)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(accentColor, 3.25)
    rimLight.position.set(-3.4, 1.4, -4.0)
    scene.add(rimLight)

    const fillLight = new THREE.DirectionalLight(0x9a89a8, 0.95)
    fillLight.position.set(2.8, -3.0, 2.6)
    scene.add(fillLight)

    const sweepLight = new THREE.PointLight(0xffffff, mode === 'splash' ? 7.5 : 3.6, 12)
    sweepLight.position.set(-3.5, 1.2, 3.2)
    scene.add(sweepLight)

    // Emblem assembly
    const assembly = new THREE.Group()
    if (mode === 'stage') {
      assembly.position.x = 0.08
    }
    scene.add(assembly)

    const emblemGeo = createLogoExtrudeGeometry()
    const faceMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      metalness: 0.4,
      roughness: 0.25,
      emissive: accentColor.clone().multiplyScalar(0.24),
      emissiveIntensity: 0.5
    })
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x261724,
      metalness: 0.86,
      roughness: 0.22,
      emissive: accentColor.clone().multiplyScalar(0.18),
      emissiveIntensity: 0.45
    })
    const emblemMesh = new THREE.Mesh(emblemGeo, [faceMat, sideMat])
    assembly.add(emblemMesh)

    const edgesGeo = new THREE.EdgesGeometry(emblemGeo, 28)
    const edgesMat = new THREE.LineBasicMaterial({
      color: inkColor,
      transparent: true,
      opacity: 0.36
    })
    const edgeLines = new THREE.LineSegments(edgesGeo, edgesMat)
    assembly.add(edgeLines)

    // Dual counter-rotating 3D gyroscope reticle rings behind the emblem
    const ringOuterGeo = new THREE.TorusGeometry(2.42, 0.006, 8, 128)
    const ringOuterMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.28
    })
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat)
    ringOuter.position.set(mode === 'stage' ? 0.08 : 0, 0, -0.58)
    scene.add(ringOuter)

    const ringInnerGeo = new THREE.TorusGeometry(2.1, 0.0045, 8, 128)
    const ringInnerMat = new THREE.MeshBasicMaterial({
      color: inkColor,
      transparent: true,
      opacity: 0.13
    })
    const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat)
    ringInner.position.set(mode === 'stage' ? 0.08 : 0, 0, -0.46)
    ringInner.rotation.x = 0.28
    ringInner.rotation.y = -0.22
    scene.add(ringInner)

    // Rich architectural background (stage mode full depth)
    const grid = mode === 'stage' ? createArchitecturalGrid(accentColor) : null
    const ceilingRails = mode === 'stage' ? createCeilingRails(accentColor) : null
    const monoliths = mode === 'stage' ? createBackdropMonoliths(accentColor) : null
    const sparks = createSparkField(accentColor)

    if (grid) scene.add(grid)
    if (ceilingRails) scene.add(ceilingRails)
    if (monoliths) scene.add(monoliths.group)
    scene.add(sparks.points)

    const updateSize = () => {
      const rect = container.getBoundingClientRect()
      const w = Math.max(120, Math.floor(rect.width))
      const h = Math.max(120, Math.floor(rect.height))
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      if (!contextLost) {
        renderer.render(scene, camera)
      }
    }
    let contextLost = false
    updateSize()

    const ro = new ResizeObserver(updateSize)
    ro.observe(container)
    window.addEventListener('resize', updateSize)

    let targetYaw = mode === 'splash' ? -1.08 : 0.18
    let targetPitch = mode === 'splash' ? 0.28 : -0.06
    let currentYaw = targetYaw
    let currentPitch = targetPitch
    let orbitYawOffset = 0
    let orbitPitchOffset = 0
    let hoverYaw = 0
    let hoverPitch = 0
    let hovering = false
    let dragging = false
    let dragStartX = 0
    let dragStartY = 0
    let dragStartYaw = 0
    let dragStartPitch = 0
    let lastEmitMs = 0
    let lastYawDeg = 999
    let lastPitchDeg = 999

    const emitAttitude = (now: number) => {
      const cb = attitudeCbRef.current
      if (!cb || now - lastEmitMs < 85) return
      const yawDeg = Math.round(((currentYaw * 180) / Math.PI) % 360)
      const pitchDeg = Math.round((currentPitch * 180) / Math.PI)
      if (yawDeg === lastYawDeg && pitchDeg === lastPitchDeg) return
      lastEmitMs = now
      lastYawDeg = yawDeg
      lastPitchDeg = pitchDeg
      cb({ yawDeg, pitchDeg })
    }

    const resetView = () => {
      orbitYawOffset = 0
      orbitPitchOffset = 0
      hoverYaw = 0
      hoverPitch = 0
      targetYaw = 0.18
      targetPitch = -0.06
    }
    resetHandlerRef.current = resetView

    const onPointerEnter = () => {
      hovering = true
    }

    const onPointerLeave = () => {
      hovering = false
      if (!dragging) {
        hoverYaw = 0
        hoverPitch = 0
      }
    }

    const onWindowPointerMove = (e: PointerEvent) => {
      if (mode !== 'stage') return
      const rect = container.getBoundingClientRect()
      if (dragging) {
        const dx = e.clientX - dragStartX
        const dy = e.clientY - dragStartY
        orbitYawOffset = dragStartYaw + dx * 0.0085
        orbitPitchOffset = Math.max(-1.15, Math.min(1.15, dragStartPitch + dy * 0.007))
        return
      }
      if (rect.width <= 0 || rect.height <= 0) return
      const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5))
      const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5))
      hoverYaw = nx * 0.58
      hoverPitch = ny * 0.36
    }

    const onDocumentPointerLeave = () => {
      hovering = false
      if (!dragging) {
        hoverYaw = 0
        hoverPitch = 0
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (mode !== 'stage' || e.button !== 0) return
      dragging = true
      dragStartX = e.clientX
      dragStartY = e.clientY
      dragStartYaw = orbitYawOffset
      dragStartPitch = orbitPitchOffset
      container.setPointerCapture(e.pointerId)
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      if (container.hasPointerCapture(e.pointerId)) {
        container.releasePointerCapture(e.pointerId)
      }
    }

    const onDoubleClick = () => {
      if (mode !== 'stage') return
      resetView()
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      contextLost = true
      setWebglFailed(true)
    }

    const onContextRestored = () => {
      contextLost = false
      setWebglFailed(false)
      updateSize()
    }

    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)
    if (mode === 'stage') {
      window.addEventListener('pointermove', onWindowPointerMove, { passive: true })
      document.addEventListener('pointerleave', onDocumentPointerLeave)
      container.addEventListener('pointerenter', onPointerEnter)
      container.addEventListener('pointerleave', onPointerLeave)
      container.addEventListener('pointerdown', onPointerDown)
      container.addEventListener('pointerup', onPointerUp)
      container.addEventListener('pointercancel', onPointerUp)
      container.addEventListener('dblclick', onDoubleClick)
    }

    const cleanup = () => {
      ro.disconnect()
      window.removeEventListener('resize', updateSize)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      if (mode === 'stage') {
        window.removeEventListener('pointermove', onWindowPointerMove)
        document.removeEventListener('pointerleave', onDocumentPointerLeave)
        container.removeEventListener('pointerenter', onPointerEnter)
        container.removeEventListener('pointerleave', onPointerLeave)
        container.removeEventListener('pointerdown', onPointerDown)
        container.removeEventListener('pointerup', onPointerUp)
        container.removeEventListener('pointercancel', onPointerUp)
        container.removeEventListener('dblclick', onDoubleClick)
      }
      resetHandlerRef.current = null
      emblemGeo.dispose()
      faceMat.dispose()
      sideMat.dispose()
      edgesGeo.dispose()
      edgesMat.dispose()
      ringOuterGeo.dispose()
      ringOuterMat.dispose()
      ringInnerGeo.dispose()
      ringInnerMat.dispose()
      if (grid) {
        grid.geometry.dispose()
        ;(grid.material as THREE.Material).dispose()
      }
      if (ceilingRails) {
        ceilingRails.geometry.dispose()
        ;(ceilingRails.material as THREE.Material).dispose()
      }
      if (monoliths) {
        for (const g of monoliths.geometries) g.dispose()
        for (const m of monoliths.materials) m.dispose()
      }
      sparks.geo.dispose()
      sparks.mat.dispose()
      envTarget.dispose()
      renderer.dispose()
    }

    if (prefersReduced && mode === 'splash') {
      assembly.rotation.set(-0.05, 0.22, 0)
      assembly.position.set(0, 0.08, 0)
      assembly.scale.setScalar(1)
      camera.position.set(0, 0.12, 5.65)
      camera.lookAt(0, 0.02, 0)
      renderer.render(scene, camera)
      emitAttitude(performance.now())
      return cleanup
    }

    let rafId = 0
    let destroyed = false
    const startMs = performance.now()
    let prevMs = startMs

    const animate = (now: number) => {
      if (destroyed || contextLost) return
      rafId = window.requestAnimationFrame(animate)
      if (document.hidden) {
        prevMs = now
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevMs) * 0.001))
      prevMs = now
      const t = (now - startMs) * 0.001

      if (!pausedRef.current && !prefersReduced) {
        const attr = sparks.geo.getAttribute('position') as THREE.BufferAttribute
        const arr = attr.array as Float32Array
        for (let i = 0; i < sparks.speeds.length; i += 1) {
          const idx = i * 3 + 1
          arr[idx] += dt * sparks.speeds[i]
          if (arr[idx] > 3.8) arr[idx] = -3.5
        }
        attr.needsUpdate = true
      }

      if (mode === 'splash') {
        const u = Math.min(1, t / 2.05)
        const eased = 1 - Math.pow(1 - u, 4)
        currentYaw = -1.08 + eased * 1.18 + Math.sin(t * 1.1) * 0.03 * eased
        currentPitch = 0.28 + eased * -0.32
        assembly.rotation.set(currentPitch, currentYaw, 0)
        assembly.position.y = (1 - eased) * -0.25 + 0.06
        assembly.scale.setScalar(0.72 + eased * 0.28)
        camera.position.z = 7.8 - eased * 2.15
        camera.lookAt(0, 0.02, 0)

        sweepLight.position.set(-4.2 + u * 8.4, 1.4 - u * 0.8, 3.3)
        ringOuter.rotation.z = t * 0.22
        ringInner.rotation.z = -t * 0.34
      } else {
        const activeMotion = !pausedRef.current && !prefersReduced && !hovering && !dragging
        const idleYaw = activeMotion ? Math.sin(t * 0.48) * 0.26 : 0
        const idlePitch = activeMotion ? Math.cos(t * 0.34) * 0.07 : 0
        const bobY = activeMotion ? Math.sin(t * 0.85) * 0.065 : 0

        targetYaw = orbitYawOffset + hoverYaw + idleYaw
        targetPitch = Math.max(-1.2, Math.min(1.2, orbitPitchOffset + hoverPitch + idlePitch))

        const damping = dragging ? 0.24 : 0.075
        currentYaw += (targetYaw - currentYaw) * damping
        currentPitch += (targetPitch - currentPitch) * damping

        assembly.rotation.set(currentPitch, currentYaw, 0)
        assembly.position.y += (bobY + 0.1 - assembly.position.y) * 0.08
        camera.lookAt(0, 0.02, 0)

        keyLight.position.set(2.8 + hoverYaw * 4.2, 3.4 - hoverPitch * 2.8, 5.2)
        if (!prefersReduced) {
          sweepLight.position.set(
            Math.sin(t * 0.55) * 3.8,
            Math.cos(t * 0.35) * 1.4 + 0.6,
            3.1
          )
        }

        if (monoliths) {
          monoliths.group.position.x += (-hoverYaw * 0.55 - monoliths.group.position.x) * 0.06
          monoliths.group.position.y += (hoverPitch * 0.32 - monoliths.group.position.y) * 0.06
          if (!pausedRef.current && !prefersReduced) {
            for (const item of monoliths.items) {
              item.mesh.position.y = item.baseY + Math.sin(t * 0.45 + item.phase) * 0.12
            }
          }
        }

        if (!pausedRef.current && !prefersReduced) {
          ringOuter.rotation.z = t * 0.12
          ringInner.rotation.z = -t * 0.18
        }
        emitAttitude(now)
      }

      renderer.render(scene, camera)
    }

    rafId = window.requestAnimationFrame(animate)

    return () => {
      destroyed = true
      window.cancelAnimationFrame(rafId)
      cleanup()
    }
  }, [mode])

  if (webglFailed) {
    return (
      <div
        ref={containerRef}
        className={`flex items-center justify-center ${className}`}
      >
        <svg viewBox={LOGO_VIEWBOX} className="h-64 w-52" aria-hidden="true">
          <path d={LOGO_FILL_PATH} fillRule="evenodd" fill="var(--accent)" />
        </svg>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full ${
        mode === 'stage' ? 'cursor-grab active:cursor-grabbing' : ''
      } ${className}`}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className="block h-full w-full"
      />
    </div>
  )
}
