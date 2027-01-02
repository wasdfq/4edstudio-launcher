import { describe, expect, it } from 'vitest'
import {
  classifyLogoContours,
  createLogoExtrudeGeometry,
  parseLogoPolygons
} from '../src/renderer/src/lib/logo-3d-geometry'
import { LOGO_STROKE_PATHS } from '../src/renderer/src/lib/logo-vector'

describe('logo-3d-geometry', () => {
  it('parses all 26 SVG polygons from LOGO_STROKE_PATHS', () => {
    const polys = parseLogoPolygons(LOGO_STROKE_PATHS)
    expect(polys.length).toBe(26)
    for (const poly of polys) {
      expect(poly.length).toBeGreaterThanOrEqual(3)
      for (const pt of poly) {
        expect(Number.isFinite(pt.x)).toBe(true)
        expect(Number.isFinite(pt.y)).toBe(true)
      }
    }
  })

  it('classifies outer shapes and inner holes without losing any contour', () => {
    const classified = classifyLogoContours(LOGO_STROKE_PATHS)
    const outerCount = classified.length
    const holeCount = classified.reduce((sum, item) => sum + item.holes.length, 0)

    expect(outerCount).toBeGreaterThan(0)
    expect(holeCount).toBeGreaterThan(0)
    expect(outerCount + holeCount).toBe(26)
  })

  it('extrudes a finite 3D logo geometry centered near the origin with positive depth', () => {
    const geo = createLogoExtrudeGeometry()
    const pos = geo.getAttribute('position')
    expect(pos.count).toBeGreaterThan(100)

    geo.computeBoundingBox()
    const bb = geo.boundingBox!
    expect(bb.max.z - bb.min.z).toBeGreaterThan(0.3)

    const centerX = (bb.min.x + bb.max.x) * 0.5
    const centerY = (bb.min.y + bb.max.y) * 0.5
    const centerZ = (bb.min.z + bb.max.z) * 0.5
    expect(Math.abs(centerX)).toBeLessThan(0.25)
    expect(Math.abs(centerY)).toBeLessThan(0.25)
    expect(Math.abs(centerZ)).toBeLessThan(0.05)

    geo.dispose()
  })
})
