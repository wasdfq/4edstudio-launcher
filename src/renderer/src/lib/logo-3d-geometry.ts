import * as THREE from 'three'
import { LOGO_STROKE_PATHS } from './logo-vector'

export interface Point2D {
  x: number
  y: number
}

export interface ClassifiedContour {
  outer: Point2D[]
  holes: Point2D[][]
}

const CENTER_X = 146.5
const CENTER_Y = 186.0
const TARGET_HEIGHT = 3.15
const SCALE = TARGET_HEIGHT / 372

/**
 * Parses SVG polygon path strings ("M x y L x y ... Z") into closed 2D rings.
 */
export function parseLogoPolygons(paths: readonly string[] = LOGO_STROKE_PATHS): Point2D[][] {
  const polygons: Point2D[][] = []
  const cmdRegex = /([ML])\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/gi

  for (const d of paths) {
    const pts: Point2D[] = []
    let match: RegExpExecArray | null
    cmdRegex.lastIndex = 0
    while ((match = cmdRegex.exec(d)) !== null) {
      const x = Number.parseFloat(match[2])
      const y = Number.parseFloat(match[3])
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      const prev = pts[pts.length - 1]
      if (prev && Math.abs(prev.x - x) < 1e-6 && Math.abs(prev.y - y) < 1e-6) continue
      pts.push({ x, y })
    }
    if (pts.length >= 2) {
      const first = pts[0]
      const last = pts[pts.length - 1]
      if (Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) {
        pts.pop()
      }
    }
    if (pts.length >= 3) {
      polygons.push(pts)
    }
  }

  return polygons
}

function signedArea(poly: Point2D[]): number {
  let sum = 0
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    sum += a.x * b.y - b.x * a.y
  }
  return sum * 0.5
}

export function polygonArea(poly: Point2D[]): number {
  return Math.abs(signedArea(poly))
}

export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x
    const yi = poly[i].y
    const xj = poly[j].x
    const yj = poly[j].y
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function cross(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function pointInTriangle(p: Point2D, a: Point2D, b: Point2D, c: Point2D): boolean {
  const c1 = cross(a, b, p)
  const c2 = cross(b, c, p)
  const c3 = cross(c, a, p)
  const hasNeg = c1 < 0 || c2 < 0 || c3 < 0
  const hasPos = c1 > 0 || c2 > 0 || c3 > 0
  return !(hasNeg && hasPos)
}

function getInteriorPoint(poly: Point2D[]): Point2D {
  const n = poly.length
  const ccw = signedArea(poly) >= 0

  for (let i = 0; i < n; i += 1) {
    const prev = poly[(i - 1 + n) % n]
    const curr = poly[i]
    const next = poly[(i + 1) % n]
    const turn = cross(prev, curr, next)
    const isConvex = ccw ? turn > 1e-4 : turn < -1e-4
    if (!isConvex) continue

    let clear = true
    for (let k = 0; k < n; k += 1) {
      if (k === i || k === (i - 1 + n) % n || k === (i + 1) % n) continue
      if (pointInTriangle(poly[k], prev, curr, next)) {
        clear = false
        break
      }
    }
    if (clear) {
      return {
        x: (prev.x + curr.x + next.x) / 3,
        y: (prev.y + curr.y + next.y) / 3
      }
    }
  }

  // Fallback to simple vertex average
  let sx = 0
  let sy = 0
  for (const p of poly) {
    sx += p.x
    sy += p.y
  }
  return { x: sx / n, y: sy / n }
}

/**
 * Classifies polygon rings into outer contours and inner holes using even-odd nesting depth.
 */
export function classifyLogoContours(
  paths: readonly string[] = LOGO_STROKE_PATHS
): ClassifiedContour[] {
  const polygons = parseLogoPolygons(paths)
  const areas = polygons.map(polygonArea)
  const probes = polygons.map(getInteriorPoint)
  const depths = polygons.map((_, idx) => {
    let depth = 0
    for (let j = 0; j < polygons.length; j += 1) {
      if (j === idx) continue
      if (pointInPolygon(probes[idx], polygons[j])) {
        depth += 1
      }
    }
    return depth
  })

  const outers: Array<{ idx: number; area: number; contour: ClassifiedContour }> = []
  for (let i = 0; i < polygons.length; i += 1) {
    if (depths[i] % 2 === 0) {
      outers.push({
        idx: i,
        area: areas[i],
        contour: { outer: polygons[i], holes: [] }
      })
    }
  }

  for (let i = 0; i < polygons.length; i += 1) {
    if (depths[i] % 2 === 0) continue
    let bestParent: { area: number; contour: ClassifiedContour } | null = null
    for (const candidate of outers) {
      if (pointInPolygon(probes[i], candidate.contour.outer)) {
        if (!bestParent || candidate.area < bestParent.area) {
          bestParent = candidate
        }
      }
    }
    if (bestParent) {
      bestParent.contour.holes.push(polygons[i])
    } else {
      outers.push({
        idx: i,
        area: areas[i],
        contour: { outer: polygons[i], holes: [] }
      })
    }
  }

  return outers.map((entry) => entry.contour)
}

function toWorldPoint(pt: Point2D): THREE.Vector2 {
  return new THREE.Vector2((pt.x - CENTER_X) * SCALE, (CENTER_Y - pt.y) * SCALE)
}

/**
 * Builds the extruded, beveled 3D 4ED Studio emblem centered around the origin.
 */
export function createLogoExtrudeGeometry(): THREE.ExtrudeGeometry {
  const classified = classifyLogoContours(LOGO_STROKE_PATHS)
  const shapes: THREE.Shape[] = []

  for (const item of classified) {
    const outerPts = item.outer.map(toWorldPoint)
    const shape = new THREE.Shape(outerPts)
    for (const hole of item.holes) {
      const holePts = hole.map(toWorldPoint)
      shape.holes.push(new THREE.Path(holePts))
    }
    shapes.push(shape)
  }

  const depth = 0.34
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.026,
    bevelSegments: 3,
    curveSegments: 2
  })

  geometry.translate(0, 0, -depth * 0.5)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}
